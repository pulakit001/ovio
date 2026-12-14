// JNI bridge to llama.cpp for the on-device notes model.
//
// One model and one context live for the whole process. generate() clears the
// KV cache, feeds the prompt, then samples tokens one by one and pushes each
// finished UTF-8 piece to Kotlin. The Kotlin side turns the pieces into text.

#include <jni.h>
#include <android/log.h>

#include <algorithm>
#include <atomic>
#include <mutex>
#include <string>
#include <vector>

#include "llama.h"

#define TAG "OvioLlm"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, TAG, __VA_ARGS__)

namespace {

std::mutex g_lock;
llama_model * g_model = nullptr;
llama_context * g_ctx = nullptr;
const llama_vocab * g_vocab = nullptr;
int g_n_ctx = 0;
std::atomic<bool> g_cancel{false};

std::string jstr(JNIEnv * env, jstring value) {
    if (value == nullptr) return {};
    const char * chars = env->GetStringUTFChars(value, nullptr);
    std::string out(chars ? chars : "");
    if (chars) env->ReleaseStringUTFChars(value, chars);
    return out;
}

// Length of the longest prefix of s that ends on a UTF-8 character boundary.
size_t utf8_prefix(const std::string & s) {
    size_t i = 0;
    size_t last = 0;
    while (i < s.size()) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        size_t need;
        if (c < 0x80) need = 1;
        else if ((c & 0xE0) == 0xC0) need = 2;
        else if ((c & 0xF0) == 0xE0) need = 3;
        else if ((c & 0xF8) == 0xF0) need = 4;
        else { i += 1; last = i; continue; }
        if (i + need > s.size()) break;
        i += need;
        last = i;
    }
    return last;
}

void release_locked() {
    if (g_ctx) {
        llama_free(g_ctx);
        g_ctx = nullptr;
    }
    if (g_model) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
    g_vocab = nullptr;
    g_n_ctx = 0;
}

}  // namespace

extern "C" {

JNIEXPORT jboolean JNICALL
Java_com_ovio_mobile_notes_LocalLlm_nativeLoad(
    JNIEnv * env, jobject, jstring jpath, jint n_ctx, jint n_threads) {
    std::lock_guard<std::mutex> guard(g_lock);
    release_locked();

    llama_backend_init();

    const std::string path = jstr(env, jpath);
    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    g_model = llama_model_load_from_file(path.c_str(), mp);
    if (g_model == nullptr) {
        LOGE("could not load model: %s", path.c_str());
        return JNI_FALSE;
    }

    g_vocab = llama_model_get_vocab(g_model);

    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = static_cast<uint32_t>(n_ctx);
    cp.n_batch = 512;
    cp.n_ubatch = 512;
    cp.n_threads = n_threads;
    cp.n_threads_batch = n_threads;
    // Quantised KV cache halves the memory the long prompt needs.
    cp.type_k = GGML_TYPE_Q8_0;
    cp.type_v = GGML_TYPE_Q8_0;
    g_ctx = llama_init_from_model(g_model, cp);
    if (g_ctx == nullptr) {
        LOGE("could not create context");
        release_locked();
        return JNI_FALSE;
    }
    g_n_ctx = n_ctx;
    LOGI("model ready: n_ctx=%d threads=%d", n_ctx, n_threads);
    return JNI_TRUE;
}

JNIEXPORT void JNICALL
Java_com_ovio_mobile_notes_LocalLlm_nativeCancel(JNIEnv *, jobject) {
    g_cancel.store(true);
}

JNIEXPORT void JNICALL
Java_com_ovio_mobile_notes_LocalLlm_nativeFree(JNIEnv *, jobject) {
    std::lock_guard<std::mutex> guard(g_lock);
    release_locked();
}

JNIEXPORT jint JNICALL
Java_com_ovio_mobile_notes_LocalLlm_nativeCountTokens(JNIEnv * env, jobject, jstring jtext) {
    std::lock_guard<std::mutex> guard(g_lock);
    if (g_vocab == nullptr) return 0;
    const std::string text = jstr(env, jtext);
    const int n = -llama_tokenize(g_vocab, text.c_str(), static_cast<int32_t>(text.size()),
                                  nullptr, 0, true, true);
    return n > 0 ? n : 0;
}

JNIEXPORT jstring JNICALL
Java_com_ovio_mobile_notes_LocalLlm_nativeGenerate(
    JNIEnv * env, jobject, jstring jprompt, jint max_tokens, jobject sink) {
    std::string prompt = jstr(env, jprompt);

    jmethodID on_token = nullptr;
    jmethodID is_cancelled = nullptr;
    if (sink != nullptr) {
        jclass cls = env->GetObjectClass(sink);
        on_token = env->GetMethodID(cls, "onToken", "(Ljava/lang/String;)V");
        is_cancelled = env->GetMethodID(cls, "isCancelled", "()Z");
        env->DeleteLocalRef(cls);
    }

    std::lock_guard<std::mutex> guard(g_lock);
    if (g_ctx == nullptr || g_vocab == nullptr) {
        return env->NewStringUTF("");
    }
    g_cancel.store(false);

    llama_memory_clear(llama_get_memory(g_ctx), true);

    // ---- tokenise, keeping the newest part if the prompt is too long ----
    int32_t n = -llama_tokenize(g_vocab, prompt.c_str(), static_cast<int32_t>(prompt.size()),
                                nullptr, 0, true, true);
    if (n <= 0) return env->NewStringUTF("");
    std::vector<llama_token> tokens(static_cast<size_t>(n));
    if (llama_tokenize(g_vocab, prompt.c_str(), static_cast<int32_t>(prompt.size()),
                       tokens.data(), n, true, true) < 0) {
        return env->NewStringUTF("");
    }
    const int32_t budget = g_n_ctx - max_tokens - 32;
    if (budget > 0 && static_cast<int32_t>(tokens.size()) > budget) {
        tokens.erase(tokens.begin(), tokens.end() - budget);
    }

    // ---- feed the prompt ----
    const int32_t batch = 512;
    for (size_t i = 0; i < tokens.size(); i += batch) {
        const int32_t k = static_cast<int32_t>(
            std::min<size_t>(batch, tokens.size() - i));
        if (llama_decode(g_ctx, llama_batch_get_one(tokens.data() + i, k)) != 0) {
            LOGE("prompt decode failed");
            return env->NewStringUTF("");
        }
    }

    // ---- sample ----
    llama_sampler * chain = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(chain, llama_sampler_init_top_k(20));
    llama_sampler_chain_add(chain, llama_sampler_init_top_p(0.9f, 1));
    llama_sampler_chain_add(chain, llama_sampler_init_temp(0.3f));
    llama_sampler_chain_add(chain, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    std::string out;
    std::string pending;
    for (int32_t i = 0; i < max_tokens; ++i) {
        const llama_token id = llama_sampler_sample(chain, g_ctx, -1);
        if (llama_vocab_is_eog(g_vocab, id)) break;

        char piece[256];
        const int32_t len = llama_token_to_piece(g_vocab, id, piece, sizeof(piece), 0, false);
        if (len > 0) {
            out.append(piece, len);
            pending.append(piece, len);
            const size_t cut = utf8_prefix(pending);
            if (cut > 0) {
                std::string ready = pending.substr(0, cut);
                pending.erase(0, cut);
                if (on_token != nullptr) {
                    jstring chunk = env->NewStringUTF(ready.c_str());
                    env->CallVoidMethod(sink, on_token, chunk);
                    env->DeleteLocalRef(chunk);
                    if (env->ExceptionCheck()) env->ExceptionClear();
                }
            }
        }
        if (llama_decode(g_ctx, llama_batch_get_one(const_cast<llama_token *>(&id), 1)) != 0) break;

        if ((i & 7) == 0) {
            if (g_cancel.load()) break;
            if (is_cancelled != nullptr && env->CallBooleanMethod(sink, is_cancelled)) break;
        }
    }
    if (!pending.empty() && on_token != nullptr) {
        jstring chunk = env->NewStringUTF(pending.c_str());
        env->CallVoidMethod(sink, on_token, chunk);
        env->DeleteLocalRef(chunk);
        if (env->ExceptionCheck()) env->ExceptionClear();
    }
    llama_sampler_free(chain);

    return env->NewStringUTF(out.c_str());
}

}  // extern "C"
