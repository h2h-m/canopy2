$root = "c:\Users\user\Downloads\stitch_medmind_network_main_graph (1)\stitch_medmind_network_main_graph"
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:5500/")
$listener.Start()
Write-Output "PS server started at http://localhost:5500/"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $reqPath = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart("/"))
    if ([string]::IsNullOrWhiteSpace($reqPath)) {
      $reqPath = "canopy_home_clean_icons_only/code.html"
    }

    $full = Join-Path $root $reqPath
    if ((Test-Path $full) -and -not (Get-Item $full).PSIsContainer) {
      try {
        $bytes = [System.IO.File]::ReadAllBytes($full)
        $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()

        switch ($ext) {
          ".html" { $ctx.Response.ContentType = "text/html; charset=utf-8" }
          ".js" { $ctx.Response.ContentType = "application/javascript; charset=utf-8" }
          ".css" { $ctx.Response.ContentType = "text/css; charset=utf-8" }
          ".json" { $ctx.Response.ContentType = "application/json; charset=utf-8" }
          ".png" { $ctx.Response.ContentType = "image/png" }
          ".jpg" { $ctx.Response.ContentType = "image/jpeg" }
          ".jpeg" { $ctx.Response.ContentType = "image/jpeg" }
          default { $ctx.Response.ContentType = "application/octet-stream" }
        }

        $ctx.Response.StatusCode = 200
        $ctx.Response.ContentLength64 = $bytes.Length
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } catch {
        $ctx.Response.StatusCode = 500
      }
    } else {
      $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
      $ctx.Response.StatusCode = 404
      $ctx.Response.ContentType = "text/plain; charset=utf-8"
      $ctx.Response.ContentLength64 = $msg.Length
      $ctx.Response.OutputStream.Write($msg, 0, $msg.Length)
    }

    $ctx.Response.OutputStream.Close()
  }
}
finally {
  $listener.Stop()
  $listener.Close()
}
