Add-Type -AssemblyName System.Drawing
$assetDir = Join-Path $PSScriptRoot '../apps/extension/public'
foreach ($size in @(16, 32, 48, 128)) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $canvas = [System.Drawing.Graphics]::FromImage($bitmap)
  $canvas.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $canvas.ScaleTransform($size / 48.0, $size / 48.0)
  $ink = [System.Drawing.ColorTranslator]::FromHtml('#38EF7D')
  $ground = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#14271C'))
  $pen = New-Object System.Drawing.Pen($ink, 3.0)
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $shield = New-Object System.Drawing.Drawing2D.GraphicsPath
  $shield.AddLine(24, 6, 37, 11)
  $shield.AddLine(37, 11, 37, 22)
  $shield.AddBezier(37, 22, 37, 32, 31, 38, 24, 42)
  $shield.AddBezier(24, 42, 17, 38, 11, 32, 11, 22)
  $shield.AddLine(11, 22, 11, 11)
  $shield.CloseFigure()
  $canvas.FillPath($ground, $shield)
  $canvas.DrawPath($pen, $shield)
  $canvas.DrawLine($pen, 18, 24, 22, 28)
  $canvas.DrawLine($pen, 22, 28, 30, 20)
  $bitmap.Save((Join-Path $assetDir "icon-${size}.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $shield.Dispose()
  $pen.Dispose()
  $ground.Dispose()
  $canvas.Dispose()
  $bitmap.Dispose()
}
