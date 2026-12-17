$port = 4321
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$websiteRoot = [System.IO.Path]::GetFullPath((Join-Path $root "..\website"))
$allowedHosts = @(
    "generativelanguage.googleapis.com",
    "api.groq.com",
    "openrouter.ai",
    "api.sambanovacloud.com",
    "api.cerebras.ai",
    "integrate.api.nvidia.com",
    "api.cohere.ai",
    "trends.google.com",
    "suggestqueries.google.com",
    "www.reddit.com",
    "dev.to",
    "api.github.com",
    "ipwho.is"
)
$allowedSiteFiles = @{
    "data/posts.json"       = (Join-Path $websiteRoot "data\posts.json")
    "data/site-config.json" = (Join-Path $websiteRoot "data\site-config.json")
    "data/analytics.json"   = (Join-Path $websiteRoot "data\analytics.json")
    "data/inbox.json"       = (Join-Path $websiteRoot "data\inbox.json")
    "sitemap.xml"           = (Join-Path $websiteRoot "sitemap.xml")
    "robots.txt"            = (Join-Path $websiteRoot "robots.txt")
    "ads.txt"               = (Join-Path $websiteRoot "ads.txt")
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$port/")
$listener.Start()
Write-Host "GigForge running at http://127.0.0.1:$port/ (Website preview: http://127.0.0.1:$port/site/)"

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $req = $context.Request
        $res = $context.Response
        $res.Headers["Cache-Control"] = "no-store"
        $reqPath = $req.Url.AbsolutePath.TrimStart('/')

        if ($reqPath -eq "api/site/files") {
            if ($req.HttpMethod -eq "GET") {
                $name = $req.QueryString["name"]
                if ($name -and $allowedSiteFiles.ContainsKey($name) -and (Test-Path $allowedSiteFiles[$name] -PathType Leaf)) {
                    $bytes = [System.IO.File]::ReadAllBytes($allowedSiteFiles[$name])
                    $res.ContentType = "application/json; charset=utf-8"
                    $res.ContentLength64 = $bytes.Length
                    $res.OutputStream.Write($bytes, 0, $bytes.Length)
                } else {
                    $res.StatusCode = 404
                }
                $res.OutputStream.Close()
                continue
            }
            if ($req.HttpMethod -eq "POST") {
                try {
                    $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
                    $payload = ($reader.ReadToEnd()) | ConvertFrom-Json
                    $name = [string]$payload.file
                    if (-not $allowedSiteFiles.ContainsKey($name)) {
                        $res.StatusCode = 403
                        $res.OutputStream.Close()
                        continue
                    }
                    $targetPath = $allowedSiteFiles[$name]
                    $parentDir = Split-Path -Parent $targetPath
                    if (-not (Test-Path $parentDir)) { New-Item -ItemType Directory -Path $parentDir -Force | Out-Null }
                    $text = if ($payload.content -is [string]) { $payload.content } else { $payload.content | ConvertTo-Json -Depth 20 }
                    [System.IO.File]::WriteAllText($targetPath, $text, [System.Text.Encoding]::UTF8)
                    $okBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
                    $res.ContentType = "application/json; charset=utf-8"
                    $res.OutputStream.Write($okBytes, 0, $okBytes.Length)
                } catch {
                    $res.StatusCode = 500
                }
                $res.OutputStream.Close()
                continue
            }
        }

        if ($reqPath -eq "api/proxy" -and $req.HttpMethod -eq "POST") {
            try {
                $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
                $rawBody = $reader.ReadToEnd()
                $payload = $rawBody | ConvertFrom-Json
                $targetUri = [System.Uri]$payload.url

                if ($targetUri.Scheme -ne "https" -or ($allowedHosts -notcontains $targetUri.Host)) {
                    $res.StatusCode = 403
                    $errBytes = [System.Text.Encoding]::UTF8.GetBytes('{"error":{"message":"Blocked host in local proxy."}}')
                    $res.ContentType = "application/json"
                    $res.OutputStream.Write($errBytes, 0, $errBytes.Length)
                    $res.OutputStream.Close()
                    continue
                }

                $headers = @{ "User-Agent" = "GigForgeStudio/2.0" }
                if ($payload.headers) {
                    $payload.headers.PSObject.Properties | ForEach-Object {
                        $headers[$_.Name] = [string]$_.Value
                    }
                }
                $method = if ($payload.method) { $payload.method } else { "POST" }
                $bodyStr = $null
                if ($null -ne $payload.body -and $method -ne "GET") {
                    $bodyStr = if ($payload.body -is [string]) { $payload.body } else { $payload.body | ConvertTo-Json -Depth 20 -Compress }
                }

                try {
                    if ($null -ne $bodyStr) {
                        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($bodyStr)
                        $webResp = Invoke-WebRequest -Uri $targetUri.AbsoluteUri -Method $method -Headers $headers -Body $bodyBytes -UseBasicParsing -TimeoutSec 45
                    } else {
                        $webResp = Invoke-WebRequest -Uri $targetUri.AbsoluteUri -Method $method -Headers $headers -UseBasicParsing -TimeoutSec 45
                    }
                    $res.StatusCode = [int]$webResp.StatusCode
                    $outBytes = [System.Text.Encoding]::UTF8.GetBytes($webResp.Content)
                    $res.ContentType = if ($webResp.Headers["Content-Type"]) { $webResp.Headers["Content-Type"] } else { "application/json; charset=utf-8" }
                } catch [System.Net.WebException] {
                    $httpResp = $_.Exception.Response
                    if ($null -ne $httpResp) {
                        $res.StatusCode = [int]$httpResp.StatusCode
                        $errReader = New-Object System.IO.StreamReader($httpResp.GetResponseStream(), [System.Text.Encoding]::UTF8)
                        $outBytes = [System.Text.Encoding]::UTF8.GetBytes($errReader.ReadToEnd())
                    } else {
                        $res.StatusCode = 502
                        $errJson = @{ error = @{ message = $_.Exception.Message } } | ConvertTo-Json -Compress
                        $outBytes = [System.Text.Encoding]::UTF8.GetBytes($errJson)
                    }
                    $res.ContentType = "application/json; charset=utf-8"
                }
                $res.ContentLength64 = $outBytes.Length
                $res.OutputStream.Write($outBytes, 0, $outBytes.Length)
            } catch {
                $res.StatusCode = 502
                $errJson = @{ error = @{ message = $_.Exception.Message } } | ConvertTo-Json -Compress
                $outBytes = [System.Text.Encoding]::UTF8.GetBytes($errJson)
                $res.ContentType = "application/json; charset=utf-8"
                $res.OutputStream.Write($outBytes, 0, $outBytes.Length)
            }
            $res.OutputStream.Close()
            continue
        }

        if ($reqPath -eq "site") {
            $res.StatusCode = 302
            $res.RedirectLocation = "/site/"
            $res.OutputStream.Close()
            continue
        }

        if ($reqPath.StartsWith("site/")) {
            $subRel = $reqPath.Substring(5)
            if ([string]::IsNullOrWhiteSpace($subRel)) { $subRel = "index.html" }
            $safePath = [System.IO.Path]::GetFullPath((Join-Path $websiteRoot ($subRel -replace '/', '\')))
            if (-not $safePath.StartsWith($websiteRoot)) { $safePath = "" }
        } else {
            if ([string]::IsNullOrWhiteSpace($reqPath)) { $reqPath = "index.html" }
            $safePath = [System.IO.Path]::GetFullPath((Join-Path $root ($reqPath -replace '/', '\')))
            if (-not $safePath.StartsWith($root)) { $safePath = "" }
        }

        if ($safePath -and (Test-Path $safePath -PathType Leaf)) {
            $ext = [System.IO.Path]::GetExtension($safePath).ToLower()
            $res.ContentType = switch ($ext) {
                ".html" { "text/html; charset=utf-8" }
                ".css"  { "text/css; charset=utf-8" }
                ".js"   { "application/javascript; charset=utf-8" }
                ".json" { "application/json; charset=utf-8" }
                ".xml"  { "application/xml; charset=utf-8" }
                ".txt"  { "text/plain; charset=utf-8" }
                ".svg"  { "image/svg+xml" }
                ".png"  { "image/png" }
                ".jpg"  { "image/jpeg" }
                default { "application/octet-stream" }
            }
            $bytes = [System.IO.File]::ReadAllBytes($safePath)
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $res.StatusCode = 404
        }
        $res.OutputStream.Close()
    }
} finally {
    $listener.Stop()
}
