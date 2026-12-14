use tauri::AppHandle;

#[tauri::command]
pub fn power_sleep(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        let status = Command::new("rundll32.exe")
            .args(["powrprof.dll,SetSuspendState", "0,1,0"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("Failed to sleep".into())
        }
    }
    #[cfg(target_os = "macos")]
    {
        use std::process::Command;
        let status = Command::new("pmset")
            .args(["sleepnow"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("Failed to sleep".into())
        }
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = app;
        Err("Sleep not supported on this platform".into())
    }
}

#[tauri::command]
pub fn power_restart(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        let status = Command::new("shutdown")
            .args(["/r", "/t", "0"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("Failed to restart".into())
        }
    }
    #[cfg(target_os = "macos")]
    {
        use std::process::Command;
        let status = Command::new("shutdown")
            .args(["-r", "now"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("Failed to restart".into())
        }
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = app;
        Err("Restart not supported on this platform".into())
    }
}

#[tauri::command]
pub fn power_shutdown(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        let status = Command::new("shutdown")
            .args(["/s", "/t", "0"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("Failed to shutdown".into())
        }
    }
    #[cfg(target_os = "macos")]
    {
        use std::process::Command;
        let status = Command::new("shutdown")
            .args(["-h", "now"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("Failed to shutdown".into())
        }
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = app;
        Err("Shutdown not supported on this platform".into())
    }
}
