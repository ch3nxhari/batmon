package com.batmon.sender.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Shared design tokens for BatMon.
 *
 * These values mirror `client/src/App.css` on the web dashboard so the
 * Android app and the PWA share one visual language (colors, radii, spacing).
 * Keep both sides in sync when changing a token.
 */
object BatMonColors {
    // Brand
    val Primary = Color(0xFF3B82F6)
    val PrimaryHover = Color(0xFF2563EB)
    val PrimaryContainer = Color(0xFFDBEAFE)
    val OnPrimaryContainer = Color(0xFF1E3A8A)

    // Status
    val Success = Color(0xFF22C55E)
    val SuccessContainer = Color(0xFFDCFCE7)
    val OnSuccessContainer = Color(0xFF166534)
    val Warning = Color(0xFFF59E0B)
    val Danger = Color(0xFFEF4444)
    val DangerContainer = Color(0xFFFEE2E2)
    val OnDangerContainer = Color(0xFF991B1B)

    // Surfaces (light theme)
    val Background = Color(0xFFF8FAFC)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceVariant = Color(0xFFF1F5F9)
    val Border = Color(0xFFE2E8F0)

    // Text
    val OnBackground = Color(0xFF1E293B)
    val OnSurface = Color(0xFF1E293B)
    val OnSurfaceVariant = Color(0xFF64748B)
    val Disabled = Color(0xFF94A3B8)
}

/** Corner radii shared with the web client (0.5rem = 8dp, 0.75rem = 12dp, 1rem = 16dp). */
object BatMonShapes {
    val Small = RoundedCornerShape(8.dp)
    val Medium = RoundedCornerShape(12.dp)
    val Large = RoundedCornerShape(16.dp)
    val Pill = RoundedCornerShape(percent = 50)
}

/** Typographic scale aligned with the client's Inter-based scale. */
object BatMonTypography {
    val TitleLarge = 24.sp
    val Title = 18.sp
    val Body = 14.sp
    val BodySmall = 13.sp
    val Label = 12.sp
}

/** Spacing scale (4dp base grid). */
object BatMonSpacing {
    val xs = 4.dp
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 24.dp
    val xxl = 32.dp
}

val BatMonShapesDefinition = Shapes(
    extraSmall = BatMonShapes.Small,
    small = BatMonShapes.Small,
    medium = BatMonShapes.Medium,
    large = BatMonShapes.Large,
    extraLarge = BatMonShapes.Large
)
