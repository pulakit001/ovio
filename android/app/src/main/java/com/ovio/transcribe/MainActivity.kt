package com.ovio.transcribe

import android.app.Activity
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import com.ovio.transcribe.ui.IntroScreen
import com.ovio.transcribe.ui.LibraryScreen
import com.ovio.transcribe.ui.ovioBg
import com.ovio.transcribe.ui.theme.LocalOvio
import com.ovio.transcribe.ui.theme.OvioTheme
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {

    private val vm: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val cfg by vm.cfg.collectAsState()
            val spec = com.ovio.transcribe.ui.theme.OvioThemes.byId(cfg.themeId)
            val dark = spec.palette.dark
            val view = LocalView.current
            val activity = LocalContext.current as? Activity
            LaunchedEffect(dark) {
                activity?.window?.let { window ->
                    val controller = WindowCompat.getInsetsController(window, view)
                    controller.isAppearanceLightStatusBars = !dark
                    controller.isAppearanceLightNavigationBars = !dark
                }
            }
            OvioTheme(themeId = cfg.themeId) {
                AppRoot(vm = vm)
            }
        }
    }
}

@Composable
private fun AppRoot(vm: MainViewModel) {
    val pal = LocalOvio.current
    val cfg by vm.cfg.collectAsState()
    val notice by vm.notice.collectAsState()
    var introMode by remember { mutableStateOf<String?>("splash") }
    var lastNotice by remember { mutableStateOf("") }

    LaunchedEffect(notice) {
        notice?.let {
            lastNotice = it
            delay(2400)
            vm.consumeNotice()
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .ovioBg(pal),
    ) {
        val mode = introMode
        if (mode != null) {
            IntroScreen(
                startAtWelcome = mode == "welcome",
                firstRun = !cfg.seenIntro,
                qwenEnabled = cfg.qwenEnabled,
                onQwenToggle = { enabled -> vm.updateCfg { it.copy(qwenEnabled = enabled) } },
                onDone = {
                    if (!cfg.seenIntro) vm.updateCfg { it.copy(seenIntro = true) }
                    introMode = null
                    vm.prepareBundled()
                },
            )
        } else {
            LibraryScreen(
                vm = vm,
                onReplayIntro = { introMode = "welcome" },
            )
        }

        // Toast
        AnimatedVisibility(
            visible = notice != null,
            enter = fadeIn(tween(200)) + slideInVertically(tween(300)) { -it },
            exit = fadeOut(tween(200)) + slideOutVertically(tween(300)) { -it },
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(top = 12.dp),
        ) {
            Box(
                modifier = Modifier
                    .padding(horizontal = 16.dp)
                    .clip(RoundedCornerShape(99.dp))
                    .background(pal.ink)
                    .padding(horizontal = 18.dp, vertical = 10.dp),
            ) {
                Text(
                    text = lastNotice,
                    fontSize = 14.sp,
                    color = pal.bg,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}
