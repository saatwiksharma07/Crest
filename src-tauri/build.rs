// build.rs - Configure WebView2 for lower memory usage on Windows

fn main() {
    // Tell WebView2 to use less memory by limiting cache and process count
    // These are set before Tauri initializes the webview
    
    #[cfg(target_os = "windows")]
    {
        // Build scripts run before starting any threads, so changing the process
        // environment here satisfies the safety requirement of `set_var`.
        unsafe {
            // Limit WebView2 cache size (in bytes) - 50MB cache limit
            std::env::set_var("WEBVIEW2_CACHE_SIZE", "52428800");

            // Use single process model to reduce memory overhead
            std::env::set_var("WEBVIEW2_PROCESS_MODEL", "single");

            // Disable unnecessary features
            std::env::set_var("WEBVIEW2_DISABLE_FEATURES", "MediaSession,PictureInPicture,WebAuth");

            // Reduce GPU memory usage
            std::env::set_var("WEBVIEW2_GPU_MEMORY_LIMIT", "128");
        }
    }
    
    // Tauri build
    tauri_build::build()
}
