package com.vexor.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val VexorVoid = Color(0xFF06070B)
val VexorSurface = Color(0xFF101420)
val VexorSurfaceElevated = Color(0xFF171D2E)
val VexorBorder = Color(0x26FFFFFF)
val VexorCobalt = Color(0xFF0A84FF)
val VexorMint = Color(0xFF00F5D4)
val VexorGreen = Color(0xFF30D158)
val VexorAmber = Color(0xFFFF9F0A)
val VexorCrimson = Color(0xFFFF453A)
val VexorTextMuted = Color(0xFF98A2B8)

private val VexorDarkScheme = darkColorScheme(
    primary = VexorCobalt,
    onPrimary = Color.White,
    secondary = VexorMint,
    onSecondary = Color(0xFF041418),
    background = VexorVoid,
    onBackground = Color(0xFFF5F7FC),
    surface = VexorSurface,
    onSurface = Color(0xFFF5F7FC),
    surfaceVariant = VexorSurfaceElevated,
    onSurfaceVariant = VexorTextMuted,
    error = VexorCrimson,
    outline = VexorBorder
)

val VexorTypography = Typography(
    headlineSmall = TextStyle(fontWeight = FontWeight.Bold, fontSize = 21.sp, letterSpacing = (-0.4).sp),
    titleMedium = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 16.sp, letterSpacing = (-0.2).sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 17.sp),
    labelMedium = TextStyle(fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
)

@Composable
fun VexorTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = VexorDarkScheme,
        typography = VexorTypography,
        content = content
    )
}
