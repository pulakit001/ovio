package com.ovio.transcribe.ui

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ovio.transcribe.MainViewModel
import com.ovio.transcribe.data.AppCfg
import com.ovio.transcribe.ui.theme.LocalOvio
import com.ovio.transcribe.ui.theme.OvioThemes

private val FONT_OPTIONS = listOf("Georgia", "SF", "Iowan", "Avenir", "Mono")

@Composable
fun SettingsScreen(
    vm: MainViewModel,
    onBack: () -> Unit,
    onReplayIntro: () -> Unit,
) {
    val pal = LocalOvio.current
    val cfg by vm.cfg.collectAsState()
    val selectedModel by vm.selectedModelId.collectAsState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .ovioBg(pal)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircleButton(
                icon = Icons.AutoMirrored.Filled.ArrowBack,
                bg = pal.panel,
                fg = pal.ink,
                contentDescription = "Back",
                onClick = onBack,
            )
            Text(
                text = "Settings",
                fontSize = 15.sp,
                color = pal.mute,
                textAlign = TextAlign.Center,
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(44.dp))
        }

        Spacer(Modifier.height(20.dp))

        // -------------------------------------------------------------- //
        // Preview card
        // -------------------------------------------------------------- //
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(pal.card)
                .padding(horizontal = 22.dp, vertical = 20.dp),
        ) {
            Text(text = "Preview", fontSize = 13.sp, color = pal.mute)
            Text(
                text = "Notes read like this: a title, a short summary, key points and " +
                    "details, written from your recording.",
                fontFamily = noteFontFamily(cfg.font),
                fontSize = (cfg.size * 1.2f).sp,
                fontWeight = FontWeight(cfg.weight),
                lineHeight = (cfg.size * 1.2f * 1.4f).sp,
                textAlign = if (cfg.align == "justify") TextAlign.Justify else TextAlign.Start,
                color = pal.ink,
                modifier = Modifier.padding(top = 10.dp, bottom = 16.dp),
            )
            Box(Modifier.fillMaxWidth().height(1.dp).background(pal.panel))
            Row(
                modifier = Modifier.padding(top = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    Modifier
                        .size(24.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(
                            Brush.sweepGradient(
                                listOf(
                                    Color(0xFFD9B8F5), Color(0xFFDFF26B),
                                    Color(0xFFEE5A2C), Color(0xFF3D4FD0), Color(0xFFD9B8F5),
                                )
                            )
                        ),
                )
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(
                        text = "Notes engine",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.ink,
                    )
                    Text(
                        text = if (cfg.notesEngine == "openrouter" && cfg.openRouterKey.isNotBlank()) {
                            "OpenRouter free router · online note with your key"
                        } else {
                            "On-device notes, nothing leaves this phone"
                        },
                        fontSize = 13.sp,
                        color = pal.mute,
                    )
                }
            }
        }

        // -------------------------------------------------------------- //
        // Transcription model (existing download/setup content)
        // -------------------------------------------------------------- //
        SectionLabel("Transcription model")
        ModelSetupSection(vm)

        // -------------------------------------------------------------- //
        // AI notes / OpenRouter
        // -------------------------------------------------------------- //
        SectionLabel("AI notes")
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(pal.panel)
                .padding(14.dp),
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SmallChoice(
                    title = "Offline",
                    desc = "Built into the app",
                    selected = cfg.notesEngine != "openrouter",
                    modifier = Modifier.weight(1f),
                ) { vm.updateCfg { it.copy(notesEngine = "offline") } }
                SmallChoice(
                    title = "OpenRouter free",
                    desc = "Online with your key",
                    selected = cfg.notesEngine == "openrouter",
                    modifier = Modifier.weight(1f),
                ) { vm.updateCfg { it.copy(notesEngine = "openrouter") } }
            }
            if (cfg.notesEngine == "openrouter") {
                Text(
                    text = "OpenRouter API key",
                    fontSize = 13.sp,
                    color = pal.mute,
                    modifier = Modifier.padding(top = 16.dp, bottom = 8.dp),
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(pal.card)
                        .padding(horizontal = 14.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (cfg.openRouterKey.isBlank()) {
                        Text(text = "sk-or-v1-…", fontSize = 15.sp, color = pal.mute)
                    }
                    BasicTextField(
                        value = cfg.openRouterKey,
                        onValueChange = { value ->
                            val clean = value.trim().take(200)
                            vm.updateCfg { it.copy(openRouterKey = clean) }
                        },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        textStyle = TextStyle(color = pal.ink, fontSize = 15.sp),
                        cursorBrush = SolidColor(pal.ink),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Text(
                    text = "Uses the openrouter/free model router. The key stays on this phone. " +
                        "Create a free key at openrouter.ai/keys.",
                    fontSize = 12.5.sp,
                    lineHeight = 17.sp,
                    color = pal.mute,
                    modifier = Modifier.padding(top = 8.dp),
                )
                Row(
                    modifier = Modifier.padding(top = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Test key",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.ink,
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .border(1.dp, pal.ink, RoundedCornerShape(99.dp))
                            .clickable { vm.testOpenRouterKey() }
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = "Model: openrouter/free",
                        fontSize = 12.5.sp,
                        color = pal.mute,
                    )
                }
            } else {
                Text(
                    text = "Notes are written on this phone from the transcript. " +
                        "Choose OpenRouter free to write longer notes with your API key.",
                    fontSize = 12.5.sp,
                    lineHeight = 17.sp,
                    color = pal.mute,
                    modifier = Modifier.padding(top = 10.dp, start = 2.dp, end = 2.dp),
                )
            }
        }

        // -------------------------------------------------------------- //
        // Translate to English
        // -------------------------------------------------------------- //
        SectionLabel("Language")
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(pal.panel)
                .padding(horizontal = 18.dp),
        ) {
            ToggleRow(
                label = "Translate to English",
                desc = "Translate each finished line while you record",
                checked = cfg.translateToEnglish,
                onToggle = { vm.updateCfg { it.copy(translateToEnglish = !it.translateToEnglish) } },
            )
            Box(Modifier.fillMaxWidth().height(1.dp).background(pal.mute.copy(alpha = 0.2f)))
            Text(
                text = "Spoken language (Qwen3-ASR)",
                fontSize = 13.sp,
                color = pal.mute,
                modifier = Modifier.padding(top = 14.dp, bottom = 2.dp),
            )
            Text(
                text = if (selectedModel == com.ovio.transcribe.data.ModelCatalog.qwen3Asr.id) {
                    "Pick the language you speak. This stops the model from mixing Kannada or Hindi with other languages."
                } else {
                    "Select Qwen3-ASR in Transcription model to use this hint."
                },
                fontSize = 12.sp,
                lineHeight = 16.sp,
                color = pal.mute,
            )
            Row(
                modifier = Modifier.padding(top = 10.dp, bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf(
                    "auto" to "Auto",
                    "en" to "English",
                    "hi" to "Hindi",
                    "kn" to "Kannada",
                ).forEach { (code, label) ->
                    val sel = cfg.asrLanguage == code
                    Text(
                        text = label,
                        fontSize = 13.sp,
                        fontWeight = if (sel) FontWeight.Medium else FontWeight.Normal,
                        color = if (sel) pal.bg else pal.ink,
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .background(if (sel) pal.ink else pal.card)
                            .clickable {
                                vm.setAsrLanguage(code)
                                vm.notify("Language hint: $label")
                            }
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                    )
                }
            }
            Box(Modifier.fillMaxWidth().height(1.dp).background(pal.mute.copy(alpha = 0.2f)))
            if (cfg.translateToEnglish) {
                Row(
                    modifier = Modifier.padding(vertical = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    SmallChoice(
                        title = "On device",
                        desc = "No key needed",
                        selected = cfg.translateEngine != "openrouter",
                        modifier = Modifier.weight(1f),
                    ) { vm.updateCfg { it.copy(translateEngine = "ondevice") } }
                    SmallChoice(
                        title = "OpenRouter free",
                        desc = "Uses your key",
                        selected = cfg.translateEngine == "openrouter",
                        modifier = Modifier.weight(1f),
                    ) { vm.updateCfg { it.copy(translateEngine = "openrouter") } }
                }
                Text(
                    text = if (cfg.translateEngine == "openrouter") {
                        "Each line goes to the openrouter/free router to become English."
                    } else {
                        "On-device translation. The first use of a language downloads a small " +
                            "language pack from Google Play services."
                    },
                    fontSize = 12.5.sp,
                    lineHeight = 17.sp,
                    color = pal.mute,
                    modifier = Modifier.padding(bottom = 14.dp, start = 2.dp, end = 2.dp),
                )
            } else {
                Spacer(Modifier.height(14.dp))
            }
        }

        // -------------------------------------------------------------- //
        // Themes: 10 full themes, each with its own colours, background,
        // font and style.
        // -------------------------------------------------------------- //
        SectionLabel("Themes")
        Text(
            text = "Pick one of 10 themes. Each theme changes the colours, the " +
                "background, the font and the style of the whole app.",
            fontSize = 13.sp,
            lineHeight = 18.sp,
            color = pal.mute,
            modifier = Modifier.padding(start = 4.dp, bottom = 12.dp),
        )
        OvioThemes.all.chunked(2).forEach { rowThemes ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                rowThemes.forEach { spec ->
                    ThemeCard(
                        spec = spec,
                        selected = cfg.themeId == spec.id,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            vm.updateCfg {
                                it.copy(themeId = spec.id, font = spec.palette.fontName)
                            }
                            vm.notify("${spec.name} theme on")
                        },
                    )
                }
                if (rowThemes.size == 1) Spacer(Modifier.weight(1f))
            }
        }

        // -------------------------------------------------------------- //
        // Reading font
        // -------------------------------------------------------------- //
        SectionLabel("Reading font")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FONT_OPTIONS.forEach { f ->
                val sel = cfg.font == f
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(20.dp))
                        .background(if (sel) pal.card else pal.panel)
                        .then(
                            if (sel) Modifier.border(1.5.dp, pal.ink, RoundedCornerShape(20.dp))
                            else Modifier
                        )
                        .clickable { vm.updateCfg { it.copy(font = f) } }
                        .padding(vertical = 14.dp, horizontal = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = "Aa",
                        fontFamily = noteFontFamily(f),
                        fontSize = 24.sp,
                        color = pal.ink,
                    )
                    Text(
                        text = f,
                        fontSize = 12.sp,
                        color = pal.mute,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
        }

        // -------------------------------------------------------------- //
        // Typography
        // -------------------------------------------------------------- //
        SectionLabel("Typography")
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(pal.panel)
                .padding(horizontal = 18.dp),
        ) {
            StepperRow(
                label = "Font size",
                value = cfg.size.toString(),
                onMinus = { vm.updateCfg { it.copy(size = (it.size - 1).coerceIn(13, 24)) } },
                onPlus = { vm.updateCfg { it.copy(size = (it.size + 1).coerceIn(13, 24)) } },
            )
            Box(Modifier.fillMaxWidth().height(1.dp).background(pal.mute.copy(alpha = 0.2f)))
            StepperRow(
                label = "Font weight",
                value = cfg.weight.toString(),
                onMinus = { vm.updateCfg { it.copy(weight = (it.weight - 100).coerceIn(300, 600)) } },
                onPlus = { vm.updateCfg { it.copy(weight = (it.weight + 100).coerceIn(300, 600)) } },
            )
        }

        // -------------------------------------------------------------- //
        // Text alignment
        // -------------------------------------------------------------- //
        SectionLabel("Text alignment")
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            listOf(
                Triple("left", "Default", "Text lines up on the left"),
                Triple("justify", "Justify", "Text spreads evenly across the width"),
            ).forEach { (value, title, desc) ->
                val sel = cfg.align == value
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(20.dp))
                        .background(if (sel) pal.card else pal.panel)
                        .then(
                            if (sel) Modifier.border(1.5.dp, pal.ink, RoundedCornerShape(20.dp))
                            else Modifier
                        )
                        .clickable { vm.updateCfg { it.copy(align = value) } }
                        .padding(14.dp),
                ) {
                    Text(text = title, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = pal.ink)
                    Text(
                        text = desc,
                        fontSize = 12.5.sp,
                        lineHeight = 16.sp,
                        color = pal.mute,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
            }
        }

        // -------------------------------------------------------------- //
        // Behavior
        // -------------------------------------------------------------- //
        SectionLabel("Behavior")
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(pal.panel)
                .padding(horizontal = 18.dp),
        ) {
            ToggleRow(
                label = "Auto-generate notes",
                desc = "Write one long note as soon as you save a recording",
                checked = cfg.autoNotes,
                onToggle = { vm.updateCfg { it.copy(autoNotes = !it.autoNotes) } },
            )
            Box(Modifier.fillMaxWidth().height(1.dp).background(pal.mute.copy(alpha = 0.2f)))
            ToggleRow(
                label = "Transitions",
                desc = "Animate screens and cards",
                checked = cfg.motion,
                onToggle = { vm.updateCfg { it.copy(motion = !it.motion) } },
            )
        }

        Text(
            text = "Replay intro",
            fontSize = 15.sp,
            color = pal.mute,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 28.dp, bottom = 4.dp)
                .clip(RoundedCornerShape(99.dp))
                .clickable(onClick = onReplayIntro)
                .padding(vertical = 10.dp),
        )
        Text(
            text = "Reset to defaults",
            fontSize = 15.sp,
            color = pal.mute,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 32.dp)
                .clip(RoundedCornerShape(99.dp))
                .clickable {
                    vm.updateCfg { AppCfg(seenIntro = it.seenIntro, seenTour = it.seenTour) }
                    vm.notify("Settings reset")
                }
                .padding(vertical = 10.dp),
        )
    }
}

@Composable
private fun ThemeCard(
    spec: com.ovio.transcribe.ui.theme.OvioThemeSpec,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val active = LocalOvio.current
    val p = spec.palette
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(22.dp))
            .background(if (p.bg2 != null) {
                Brush.verticalGradient(listOf(p.bg, p.bg2))
            } else {
                Brush.verticalGradient(listOf(p.bg, p.bg))
            })
            .then(
                if (selected) Modifier.border(2.dp, active.ink, RoundedCornerShape(22.dp))
                else Modifier.border(1.dp, active.mute.copy(alpha = 0.3f), RoundedCornerShape(22.dp))
            )
            .clickable(onClick = onClick)
            .padding(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            // Mini preview card in the theme's own font and ink
            Box(
                modifier = Modifier
                    .size(width = 46.dp, height = 34.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(p.card)
                    .padding(start = 6.dp, top = 5.dp),
            ) {
                Text(
                    text = "Aa",
                    fontFamily = p.font,
                    fontSize = 13.sp,
                    fontWeight = p.titleWeight,
                    color = p.ink,
                )
            }
            Spacer(Modifier.width(8.dp))
            Box(
                Modifier
                    .size(9.dp)
                    .clip(CircleShape)
                    .background(p.rec),
            )
            Spacer(Modifier.weight(1f))
            if (selected) {
                Text(
                    text = "ON",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = p.ink,
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        Text(
            text = spec.name,
            fontFamily = p.font,
            fontSize = 17.sp,
            fontWeight = p.titleWeight,
            color = p.ink,
        )
        Text(
            text = spec.desc,
            fontFamily = p.font,
            fontSize = 11.5.sp,
            lineHeight = 14.5.sp,
            color = p.mute,
            modifier = Modifier.padding(top = 2.dp),
        )
        Spacer(Modifier.height(10.dp))
        // Style strip: small sample of ink, panel and accent colours
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Box(Modifier.weight(1f).height(6.dp).clip(RoundedCornerShape(99.dp)).background(p.ink))
            Box(Modifier.weight(1f).height(6.dp).clip(RoundedCornerShape(99.dp)).background(p.panel))
            Box(Modifier.weight(1f).height(6.dp).clip(RoundedCornerShape(99.dp)).background(p.rec))
        }
    }
}

@Composable
private fun SmallChoice(
    title: String,
    desc: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val pal = LocalOvio.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .background(if (selected) pal.card else Color.Transparent)
            .then(
                if (selected) Modifier.border(1.5.dp, pal.ink, RoundedCornerShape(18.dp))
                else Modifier
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 12.dp),
    ) {
        Text(
            text = title,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium,
            color = pal.ink,
        )
        Text(
            text = desc,
            fontSize = 11.5.sp,
            lineHeight = 15.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

@Composable
private fun SectionLabel(text: String) {
    val pal = LocalOvio.current
    Text(
        text = text,
        fontSize = 13.sp,
        color = pal.mute,
        modifier = Modifier.padding(start = 4.dp, top = 26.dp, bottom = 10.dp),
    )
}

@Composable
private fun StepperRow(
    label: String,
    value: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit,
) {
    val pal = LocalOvio.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 15.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(text = label, fontSize = 16.sp, color = pal.ink)
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(99.dp))
                .background(pal.card)
                .padding(3.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            StepperButton("−", onMinus, "Decrease $label")
            Text(
                text = value,
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium,
                color = pal.ink,
                textAlign = TextAlign.Center,
                modifier = Modifier.width(38.dp),
            )
            StepperButton("+", onPlus, "Increase $label")
        }
    }
}

@Composable
private fun StepperButton(text: String, onClick: () -> Unit, desc: String) {
    val pal = LocalOvio.current
    Box(
        modifier = Modifier
            .size(32.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text = text, fontSize = 18.sp, color = pal.ink)
    }
}

@Composable
private fun ToggleRow(
    label: String,
    desc: String,
    checked: Boolean,
    onToggle: () -> Unit,
) {
    val pal = LocalOvio.current
    val offset by animateDpAsState(
        targetValue = if (checked) 23.dp else 3.dp,
        animationSpec = tween(220),
        label = "switchThumb",
    )
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 15.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = label, fontSize = 16.sp, color = pal.ink)
            Text(
                text = desc,
                fontSize = 12.5.sp,
                lineHeight = 16.sp,
                color = pal.mute,
                modifier = Modifier.padding(top = 3.dp),
            )
        }
        Spacer(Modifier.width(12.dp))
        Box(
            modifier = Modifier
                .size(width = 52.dp, height = 32.dp)
                .clip(RoundedCornerShape(99.dp))
                .background(if (checked) pal.ink else pal.mute.copy(alpha = 0.35f))
                .clickable(onClick = onToggle),
        ) {
            Box(
                Modifier
                    .padding(start = offset)
                    .size(26.dp)
                    .clip(CircleShape)
                    .background(if (checked) pal.bg else Color.White),
            )
        }
    }
}
