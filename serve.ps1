# Servidor local simples para visualizar o site: powershell -File serve.ps1
param([int]$Port = 8080)
$root = $PSScriptRoot
$types = @{ ".html"="text/html; charset=utf-8"; ".css"="text/css; charset=utf-8"; ".js"="text/javascript; charset=utf-8";
  ".jpg"="image/jpeg"; ".jpeg"="image/jpeg"; ".png"="image/png"; ".webp"="image/webp"; ".gif"="image/gif"; ".svg"="image/svg+xml"; ".ico"="image/x-icon"; ".webm"="video/webm"; ".mp4"="video/mp4";
  ".json"="application/json; charset=utf-8"; ".webmanifest"="application/manifest+json" }
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Servindo $root em http://localhost:$Port/"
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart("/")
  if ($path -eq "") { $path = "index.html" }
  $file = [IO.Path]::GetFullPath((Join-Path $root $path))
  # Pastas de verdade (ex.: /studio/) entregam o index.html delas, como o servidor da HostGator.
  if (Test-Path $file -PathType Container) {
    if (-not $path.EndsWith("/")) { $ctx.Response.Redirect("/$path/"); $ctx.Response.Close(); continue }
    $file = Join-Path $file "index.html"
  }
  # Endereços sem extensão que não são arquivos (/about, /bjorn...) recebem o site, como no .htaccess.
  if (-not (Test-Path $file -PathType Leaf) -and -not [IO.Path]::GetExtension($path)) { $file = Join-Path $root "index.html" }
  if ($file.StartsWith($root) -and (Test-Path $file -PathType Leaf)) {
    $bytes = [IO.File]::ReadAllBytes($file)
    $ext = [IO.Path]::GetExtension($file).ToLower()
    $ctx.Response.ContentType = if ($types[$ext]) { $types[$ext] } else { "application/octet-stream" }
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else { $ctx.Response.StatusCode = 404 }
  $ctx.Response.Close()
}
