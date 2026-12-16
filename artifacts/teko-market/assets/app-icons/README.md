# TEKO native icon artwork

This folder intentionally contains no new or temporary icon artwork. The
existing `assets/icon.png` remains TEKO's default green icon.

When the final artwork is ready, provide square PNG source files at least
1024 × 1024 pixels in `variants/` using these exact names:

- `black.png`
- `white.png`
- `special.png`
- `promotional.png`

Keep the classic green image as `assets/icon.png`; the build plugin uses it for
the default native icon. Use a centered mark with safe margins and avoid text
that becomes unreadable at launcher size. The build plugin creates Android
launcher densities and iOS alternate-icon asset catalogs from these source
images during Expo Prebuild/EAS Build. An uploaded admin preview is not a
native resource and cannot activate an icon in an already-built app.
