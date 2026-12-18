package com.ovio.transcribe.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ovio.transcribe.ui.theme.LocalOvio

data class TourStep(
    val title: String,
    val body: String,
    val target: Rect?,
)

/**
 * First-run guided tour. It dims the screen, cuts a hole around one UI part
 * and shows a short card. The user can skip at any time.
 */
@Composable
fun TourOverlay(
    steps: List<TourStep>,
    onDone: () -> Unit,
) {
    val pal = LocalOvio.current
    val density = LocalDensity.current.density
    var index by remember { mutableIntStateOf(0) }
    val step = steps.getOrNull(index) ?: return
    val last = index == steps.lastIndex

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .clickable(enabled = false, onClick = {}),
    ) {
        val screenW = constraints.maxWidth.toFloat()
        val screenH = constraints.maxHeight.toFloat()
        val hole = step.target?.let { r ->
            val pad = 8f * density
            Rect(
                left = (r.left - pad).coerceAtLeast(0f),
                top = (r.top - pad).coerceAtLeast(0f),
                right = (r.right + pad).coerceAtMost(screenW),
                bottom = (r.bottom + pad).coerceAtMost(screenH),
            )
        }

        Canvas(modifier = Modifier.fillMaxSize()) {
            val scrim = Color.Black.copy(alpha = 0.62f)
            if (hole == null) {
                drawRect(color = scrim)
            } else {
                val path = Path().apply {
                    fillType = PathFillType.EvenOdd
                    addRect(Rect(0f, 0f, size.width, size.height))
                    addRect(hole)
                }
                drawPath(path, color = scrim)
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.9f),
                    topLeft = Offset(hole.left, hole.top),
                    size = Size(hole.width, hole.height),
                    cornerRadius = CornerRadius(18.dp.toPx()),
                    style = Stroke(width = 2.dp.toPx()),
                )
            }
        }

        // Put the card on the side away from the highlighted part.
        val holeLow = hole != null && hole.center.y > screenH * 0.55f
        Column(
            modifier = Modifier
                .align(if (holeLow) Alignment.TopCenter else Alignment.BottomCenter)
                .then(if (holeLow) Modifier.statusBarsPadding() else Modifier.navigationBarsPadding())
                .padding(horizontal = 20.dp, vertical = 24.dp)
                .fillMaxWidth()
                .clip(RoundedCornerShape(26.dp))
                .background(pal.card)
                .padding(20.dp),
        ) {
            Text(
                text = "${index + 1} of ${steps.size}",
                fontSize = 12.sp,
                letterSpacing = 0.6.sp,
                color = pal.mute,
            )
            Text(
                text = step.title,
                fontSize = 22.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = (-0.8).sp,
                color = pal.ink,
                modifier = Modifier.padding(top = 6.dp),
            )
            Text(
                text = step.body,
                fontSize = 15.sp,
                lineHeight = 21.sp,
                color = pal.mute,
                modifier = Modifier.padding(top = 8.dp),
            )
            Spacer(Modifier.height(18.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Skip tour",
                    fontSize = 15.sp,
                    color = pal.mute,
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .clickable(onClick = onDone)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                )
                Spacer(Modifier.weight(1f))
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .background(pal.ink)
                        .clickable {
                            if (last) onDone() else index++
                        }
                        .padding(horizontal = 22.dp, vertical = 12.dp),
                ) {
                    Text(
                        text = if (last) "Start using Ovio" else "Next",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.bg,
                    )
                }
            }
        }
    }
}
