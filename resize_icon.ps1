Add-Type -AssemblyName System.Drawing
$basePath = "C:\Users\stijn.wouters\OneDrive - Sancta Maria Leuven\Bureaublad\Op Tijd"
$img = [System.Drawing.Image]::FromFile("$basePath\OpTijd app logo final.png")
$bmp = New-Object System.Drawing.Bitmap(192, 192)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($img, 0, 0, 192, 192)
$bmp.Save("$basePath\OpTijd app logo 192.png", [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
$img.Dispose()
Write-Host "192x192 icon created successfully"
