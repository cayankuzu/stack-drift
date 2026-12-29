; electron-builder keeps a second copy of the installer for auto-updates. This game has none, so the player gets the space back.
!macro customInstall
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\stack-drift-updater"
!macroend
