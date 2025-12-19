$http = [System.Net.HttpListener]::new()
$http.Prefixes.Add("http://localhost:8000/")
$http.Start()

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "   Sambidhan AI - Local Development Server" -ForegroundColor Green
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Server running at: " -NoNewline
Write-Host "http://localhost:8000" -ForegroundColor Yellow
Write-Host ""
Write-Host "Open these URLs in your browser:" -ForegroundColor Cyan
Write-Host "  - Homepage:     http://localhost:8000/index.html" -ForegroundColor White
Write-Host "  - Login:        http://localhost:8000/login.html" -ForegroundColor White
Write-Host "  - Dashboard:    http://localhost:8000/dashboard.html" -ForegroundColor White
Write-Host "  - AI Assistant: http://localhost:8000/ai-assistant.html" -ForegroundColor White
Write-Host "  - News:         http://localhost:8000/news.html" -ForegroundColor White
Write-Host "  - Search:       http://localhost:8000/search.html" -ForegroundColor White
Write-Host "  - Bare Acts:    http://localhost:8000/bare-acts.html" -ForegroundColor White
Write-Host ""
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Red
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

# MIME types
$mimeTypes = @{
    ".html" = "text/html"
    ".css" = "text/css"
    ".js" = "application/javascript"
    ".json" = "application/json"
    ".png" = "image/png"
    ".jpg" = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".gif" = "image/gif"
    ".svg" = "image/svg+xml"
    ".ico" = "image/x-icon"
    ".woff" = "font/woff"
    ".woff2" = "font/woff2"
    ".ttf" = "font/ttf"
}

$rootPath = $PSScriptRoot
if (-not $rootPath) { $rootPath = Get-Location }

try {
    while ($http.IsListening) {
        $context = $http.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $urlPath = $request.Url.LocalPath
        if ($urlPath -eq "/") { $urlPath = "/index.html" }
        
        $filePath = Join-Path $rootPath $urlPath.TrimStart("/")
        
        if (Test-Path $filePath -PathType Leaf) {
            $extension = [System.IO.Path]::GetExtension($filePath).ToLower()
            $mimeType = $mimeTypes[$extension]
            if (-not $mimeType) { $mimeType = "application/octet-stream" }
            
            $response.ContentType = $mimeType
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            $response.Headers.Add("Access-Control-Allow-Headers", "*")
            
            $content = [System.IO.File]::ReadAllBytes($filePath)
            $response.ContentLength64 = $content.Length
            $response.OutputStream.Write($content, 0, $content.Length)
            
            Write-Host "[$(Get-Date -Format 'HH:mm:ss')] " -NoNewline -ForegroundColor DarkGray
            Write-Host "200 " -NoNewline -ForegroundColor Green
            Write-Host "$urlPath" -ForegroundColor White
        } else {
            $response.StatusCode = 404
            $errorMsg = [System.Text.Encoding]::UTF8.GetBytes("<h1>404 Not Found</h1><p>$urlPath</p>")
            $response.ContentType = "text/html"
            $response.ContentLength64 = $errorMsg.Length
            $response.OutputStream.Write($errorMsg, 0, $errorMsg.Length)
            
            Write-Host "[$(Get-Date -Format 'HH:mm:ss')] " -NoNewline -ForegroundColor DarkGray
            Write-Host "404 " -NoNewline -ForegroundColor Red
            Write-Host "$urlPath" -ForegroundColor White
        }
        
        $response.Close()
    }
} finally {
    $http.Stop()
    Write-Host "Server stopped." -ForegroundColor Yellow
}
