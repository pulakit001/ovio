# Third-party notices

Ovio Mobile runs three models on the phone, all inside the APK. This file
records what it ships, who made it and under which license.

## NVIDIA Parakeet TDT 0.6B v3 (ONNX)

- Model: NVIDIA Parakeet TDT 0.6B v3
- Creator: NVIDIA Corporation
- Source: https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3
- ONNX conversion: sherpa-onnx project (k2-fsa), https://github.com/k2-fsa/sherpa-onnx
- Download used by the app: https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8
- Changes: the weights are not modified by this app. The ONNX files were
  converted from NVIDIA's checkpoint by the sherpa-onnx project, and the int8
  variant was quantized to int8.
- License: Creative Commons Attribution 4.0 International (CC BY 4.0),
  https://creativecommons.org/licenses/by/4.0/

The material is provided "as is". NVIDIA is the author of the model weights
only. Ovio is not affiliated with, sponsored by, or endorsed by NVIDIA. NVIDIA
and Parakeet are trademarks of NVIDIA Corporation and are used only to identify
the model.

## sherpa-onnx

- Project: https://github.com/k2-fsa/sherpa-onnx
- Author: the k2-fsa / sherpa-onnx contributors
- License: Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0
- Full text: `mobile/public/licenses/apache-2.0.txt`
- Changes: used as a compiled library, unmodified.

## Silero VAD

- File: `silero_vad.onnx`, Silero Voice Activity Detector
- Copyright (c) 2020-present Silero Team
- Source: https://github.com/snakers4/silero-vad
- License: MIT, full text in `mobile/public/licenses/mit-silero-vad.txt`

## OpenAI Whisper medium (ONNX)

- Model: OpenAI Whisper medium, multilingual
- Creator: OpenAI
- ONNX conversion: sherpa-onnx project (k2-fsa), https://github.com/k2-fsa/sherpa-onnx
- Download used by the app:
  https://huggingface.co/csukuangfj/sherpa-onnx-whisper-medium
- Used for: Hindi speech, written as English text (the translate task).
- Changes: the weights are not modified by this app. The ONNX files were
  converted by the sherpa-onnx project and quantised to int8.
- License: MIT, https://github.com/openai/whisper/blob/main/LICENSE

## Qwen3 0.6B (GGUF, 4-bit)

- Model: Qwen3 0.6B
- Creator: Alibaba Cloud (Qwen team)
- Source: https://huggingface.co/Qwen/Qwen3-0.6B
- GGUF quantisation: unsloth, https://huggingface.co/unsloth/Qwen3-0.6B-GGUF
- Download used by the app:
  https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf
- Used for: writing the notes on the phone.
- Changes: quantised to 4 bits (Q4_K_M) by the GGUF publisher. This app does
  not change the weights.
- License: Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0

## llama.cpp

- Project: https://github.com/ggml-org/llama.cpp
- Author: the ggml-org and llama.cpp contributors
- License: MIT, https://github.com/ggml-org/llama.cpp/blob/master/LICENSE
- Changes: built unmodified for arm64 Android with the Android NDK. The small
  JNI bridge in `android/app/src/main/cpp/ovio_llm.cpp` is part of Ovio.

## Ovio

Ovio is licensed under the MIT License. See `LICENSE` in the repository root.
