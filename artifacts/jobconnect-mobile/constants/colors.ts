/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#164d35',
    tint: '#238b5b',

    // Core surfaces
    background: '#ffffff',
    foreground: '#164d35',

    // Cards / elevated surfaces
    card: '#ffffff',
    cardForeground: '#164d35',

    // Primary action color (buttons, links, active states)
    primary: '#238b5b',
    primaryForeground: '#ffffff',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#eef8f2',
    secondaryForeground: '#164d35',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#edf7f1',
    mutedForeground: '#5b7567',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#bfeeda',
    accentForeground: '#176441',

    // Destructive actions (delete, error states)
    destructive: '#ef4444',
    destructiveForeground: '#ffffff',

    // Borders and input outlines
    border: '#d7eadf',
    input: '#d7eadf',
  },

  dark: {
    text: '#e4f4eb',
    tint: '#65d69d',
    background: '#101c16',
    foreground: '#e4f4eb',
    card: '#192a21',
    cardForeground: '#e4f4eb',
    primary: '#65d69d',
    primaryForeground: '#10271b',
    secondary: '#243c2e',
    secondaryForeground: '#e4f4eb',
    muted: '#24352b',
    mutedForeground: '#acc5b5',
    accent: '#2c513c',
    accentForeground: '#b9f1d0',
    destructive: '#ff8080',
    destructiveForeground: '#201010',
    border: '#3c5848',
    input: '#3c5848',
  },
  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 8,
};

export default colors;
