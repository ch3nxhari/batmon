package com.batmon.sender.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * BatMon theme built on the shared design tokens in [Design.kt].
 * Values are kept aligned with the web client (client/src/App.css).
 */

// Dark-theme surfaces (inverted counterparts of the light tokens).
private val DarkBackground = Color(0xFF0F172A)
private val DarkSurface = Color(0xFF1E293B)
private val DarkSurfaceVariant = Color(0xFF334155)
private val DarkBorder = Color(0xFF334155)
private val DarkPrimaryContainer = Color(0xFF1E3A8A)
private val DarkDangerContainer = Color(0xFF7F1D1D)

private val LightColorScheme = lightColorScheme(
    primary = BatMonColors.Primary,
    onPrimary = BatMonColors.Surface,
    primaryContainer = BatMonColors.PrimaryContainer,
    onPrimaryContainer = BatMonColors.OnPrimaryContainer,
    secondary = BatMonColors.Success,
    onSecondary = BatMonColors.Surface,
    tertiary = BatMonColors.Warning,
    error = BatMonColors.Danger,
    onError = BatMonColors.Surface,
    errorContainer = BatMonColors.DangerContainer,
    onErrorContainer = BatMonColors.OnDangerContainer,
    background = BatMonColors.Background,
    onBackground = BatMonColors.OnBackground,
    surface = BatMonColors.Surface,
    onSurface = BatMonColors.OnSurface,
    surfaceVariant = BatMonColors.SurfaceVariant,
    onSurfaceVariant = BatMonColors.OnSurfaceVariant,
    outline = BatMonColors.Border,
    outlineVariant = BatMonColors.Border
)

/**
 * Dark scheme mirrors the same tokens with inverted surfaces so the app
 * still feels like the same product at night.
 */
private val DarkColorScheme = darkColorScheme(
    primary = BatMonColors.Primary,
    onPrimary = BatMonColors.Surface,
    primaryContainer = DarkPrimaryContainer,
    onPrimaryContainer = BatMonColors.PrimaryContainer,
    secondary = BatMonColors.Success,
    onSecondary = BatMonColors.Surface,
    tertiary = BatMonColors.Warning,
    error = BatMonColors.Danger,
    onError = BatMonColors.Surface,
    errorContainer = DarkDangerContainer,
    onErrorContainer = BatMonColors.DangerContainer,
    background = DarkBackground,
    onBackground = BatMonColors.Surface,
    surface = DarkSurface,
    onSurface = BatMonColors.Surface,
    surfaceVariant = DarkSurfaceVariant,
    onSurfaceVariant = BatMonColors.Disabled,
    outline = DarkBorder,
    outlineVariant = DarkBorder
)

@Composable
fun BatteryNotificationTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        shapes = BatMonShapesDefinition,
        content = content
    )
}
