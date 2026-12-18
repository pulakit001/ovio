package com.ovio.transcribe.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight

/** Ovio palette tokens. */
data class OvioPalette(
    val bg: Color,
    val ink: Color,
    val mute: Color,
    val panel: Color,
    val card: Color,
    val rec: Color,
    val dark: Boolean,
    /** Second colour of the background gradient; null means a solid background. */
    val bg2: Color? = null,
    /** Theme font family, applied to all text in the app. */
    val font: FontFamily = FontFamily.SansSerif,
    /** Font family name stored in the settings (Georgia, SF, Iowan, Avenir, Mono). */
    val fontName: String = "SF",
    /** Weight for big titles. */
    val titleWeight: FontWeight = FontWeight.Normal,
    /** Extra letter spacing for big titles, in sp. */
    val titleTracking: Float = 0f,
)

private val LightColors: ColorScheme get() = lightColorScheme(
    primary = Color(0xFF111214),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE6E8EB),
    onPrimaryContainer = Color(0xFF111214),
    secondary = Color(0xFF111214),
    onSecondary = Color.White,
    background = Color(0xFFF3F4F6),
    onBackground = Color(0xFF111214),
    surface = Color(0xFFF3F4F6),
    onSurface = Color(0xFF111214),
    surfaceVariant = Color(0xFFE6E8EB),
    onSurfaceVariant = Color(0xFF8D9097),
    outline = Color(0xFF8D9097),
    error = Color(0xFFE5484D),
)

private val DarkColors: ColorScheme get() = darkColorScheme(
    primary = Color(0xFFECEEF1),
    onPrimary = Color(0xFF111214),
    primaryContainer = Color(0xFF1B1C1F),
    onPrimaryContainer = Color(0xFFECEEF1),
    secondary = Color(0xFFECEEF1),
    onSecondary = Color(0xFF111214),
    background = Color(0xFF0D0E10),
    onBackground = Color(0xFFECEEF1),
    surface = Color(0xFF0D0E10),
    onSurface = Color(0xFFECEEF1),
    surfaceVariant = Color(0xFF1B1C1F),
    onSurfaceVariant = Color(0xFF70737B),
    outline = Color(0xFF70737B),
    error = Color(0xFFFF6B60),
)

/** One of the 10 selectable themes: its own colours, background, font and style. */
data class OvioThemeSpec(
    val id: String,
    val name: String,
    val desc: String,
    val palette: OvioPalette,
)

object OvioThemes {

    private fun serif() = FontFamily.Serif
    private fun sans() = FontFamily.SansSerif
    private fun mono() = FontFamily.Monospace

    val all: List<OvioThemeSpec> = listOf(
        OvioThemeSpec(
            "classic", "Classic",
            "Soft grey, serif titles, red record dot",
            OvioPalette(
                bg = Color(0xFFF3F4F6), ink = Color(0xFF111214), mute = Color(0xFF8D9097),
                panel = Color(0xFFE6E8EB), card = Color(0xFFFFFFFF), rec = Color(0xFFFF3B30),
                dark = false, font = serif(), fontName = "Georgia",
                titleWeight = FontWeight.Normal, titleTracking = -1.8f,
            ),
        ),
        OvioThemeSpec(
            "midnight", "Midnight",
            "Deep black, clean sans, calm at night",
            OvioPalette(
                bg = Color(0xFF0D0E10), ink = Color(0xFFECEEF1), mute = Color(0xFF70737B),
                panel = Color(0xFF1B1C1F), card = Color(0xFF1B1C1F), rec = Color(0xFFFF3B30),
                dark = true, font = sans(), fontName = "SF",
                titleWeight = FontWeight.Light, titleTracking = -1.8f,
            ),
        ),
        OvioThemeSpec(
            "paper", "Paper",
            "Warm cream page, ink serif, soft brown",
            OvioPalette(
                bg = Color(0xFFF7F1E3), ink = Color(0xFF2E2418), mute = Color(0xFF8C7B65),
                panel = Color(0xFFEDE4D0), card = Color(0xFFFFFBF2), rec = Color(0xFFC8452C),
                dark = false, bg2 = Color(0xFFEFE3C8), font = serif(), fontName = "Iowan",
                titleWeight = FontWeight.Medium, titleTracking = -1.4f,
            ),
        ),
        OvioThemeSpec(
            "forest", "Forest",
            "Dark green canopy with mint ink",
            OvioPalette(
                bg = Color(0xFF0D1F16), ink = Color(0xFFE6F4EA), mute = Color(0xFF7E9F8B),
                panel = Color(0xFF16301F), card = Color(0xFF1B3A27), rec = Color(0xFF7BE495),
                dark = true, bg2 = Color(0xFF12311F), font = sans(), fontName = "Avenir",
                titleWeight = FontWeight.Medium, titleTracking = -1.2f,
            ),
        ),
        OvioThemeSpec(
            "ocean", "Ocean",
            "Blue tide, light on the horizon",
            OvioPalette(
                bg = Color(0xFF0A1A2A), ink = Color(0xFFE8F3FC), mute = Color(0xFF7D9BB8),
                panel = Color(0xFF122B41), card = Color(0xFF153550), rec = Color(0xFF4FC3F7),
                dark = true, bg2 = Color(0xFF0E3A5C), font = sans(), fontName = "SF",
                titleWeight = FontWeight.Medium, titleTracking = -1.6f,
            ),
        ),
        OvioThemeSpec(
            "sunset", "Sunset",
            "Peach to rose gradient, bright serif",
            OvioPalette(
                bg = Color(0xFFFFE9D6), ink = Color(0xFF3B1F1F), mute = Color(0xFF9A6B63),
                panel = Color(0xFFFFD5BE), card = Color(0xFFFFF4EA), rec = Color(0xFFE5482F),
                dark = false, bg2 = Color(0xFFFFC2C8), font = serif(), fontName = "Georgia",
                titleWeight = FontWeight.Medium, titleTracking = -1.2f,
            ),
        ),
        OvioThemeSpec(
            "mono", "Mono",
            "Pure white and black, mono type",
            OvioPalette(
                bg = Color(0xFFFFFFFF), ink = Color(0xFF000000), mute = Color(0xFF757575),
                panel = Color(0xFFEDEDED), card = Color(0xFFF7F7F7), rec = Color(0xFFE00000),
                dark = false, font = mono(), fontName = "Mono",
                titleWeight = FontWeight.Bold, titleTracking = -1.6f,
            ),
        ),
        OvioThemeSpec(
            "neon", "Neon",
            "Dark violet glow with hot pink accents",
            OvioPalette(
                bg = Color(0xFF090A14), ink = Color(0xFFEDEBFF), mute = Color(0xFF8B86BC),
                panel = Color(0xFF16142B), card = Color(0xFF1B1836), rec = Color(0xFFFF2D95),
                dark = true, bg2 = Color(0xFF1A0E36), font = sans(), fontName = "Avenir",
                titleWeight = FontWeight.Bold, titleTracking = -1.0f,
            ),
        ),
        OvioThemeSpec(
            "blossom", "Blossom",
            "Soft pink bloom, dark plum ink",
            OvioPalette(
                bg = Color(0xFFFFF1F6), ink = Color(0xFF3B1F2B), mute = Color(0xFFA0788A),
                panel = Color(0xFFFFDFEB), card = Color(0xFFFFF8FB), rec = Color(0xFFE8447A),
                dark = false, bg2 = Color(0xFFF3DDF5), font = serif(), fontName = "Iowan",
                titleWeight = FontWeight.Normal, titleTracking = -1.4f,
            ),
        ),
        OvioThemeSpec(
            "sand", "Sand",
            "Desert earth tones, steady sans",
            OvioPalette(
                bg = Color(0xFFEFE5D2), ink = Color(0xFF32281A), mute = Color(0xFF917F63),
                panel = Color(0xFFE2D3B8), card = Color(0xFFF9F2E4), rec = Color(0xFFD1601E),
                dark = false, bg2 = Color(0xFFE7CFA8), font = sans(), fontName = "SF",
                titleWeight = FontWeight.Medium, titleTracking = -1.5f,
            ),
        ),
    )

    val defaultId = "classic"

    fun byId(id: String): OvioThemeSpec =
        all.firstOrNull { it.id == id } ?: all.first()
}

val LocalOvio = staticCompositionLocalOf { OvioThemes.all.first().palette }

@Composable
fun OvioTheme(themeId: String, content: @Composable () -> Unit) {
    val spec = OvioThemes.byId(themeId)
    val pal = spec.palette
    CompositionLocalProvider(
        LocalOvio provides pal,
        androidx.compose.material3.LocalTextStyle provides TextStyle(
            fontFamily = pal.font,
            color = pal.ink,
        ),
    ) {
        MaterialTheme(
            colorScheme = if (pal.dark) DarkColors else LightColors,
            content = content,
        )
    }
}
