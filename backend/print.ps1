param([switch]$List,[string]$JobPath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Drawing
if ($List) {
  $items = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { @{ name = [string]$_; virtual = ($_ -match 'PDF|XPS|OneNote|Fax') } })
  ConvertTo-Json -InputObject $items -Compress
  exit
}
$job = Get-Content -LiteralPath $JobPath -Raw -Encoding UTF8 | ConvertFrom-Json
$image = [System.Drawing.Image]::FromFile($job.bitmap)
$document = [System.Drawing.Printing.PrintDocument]::new()
try {
  $document.PrinterSettings.PrinterName = $job.printer
  if (-not $document.PrinterSettings.IsValid) { throw 'Impresora no disponible.' }
  $document.DocumentName = 'Dulce Ana - Ticket'
  $document.PrintController = [System.Drawing.Printing.StandardPrintController]::new()
  $paperWidth = [int][Math]::Round([double]$job.width / 25.4 * 100)
  $paperHeight = [int][Math]::Min(1100, [Math]::Max(200, $image.Height / $image.Width * $paperWidth + 20))
  $document.DefaultPageSettings.PaperSize = [System.Drawing.Printing.PaperSize]::new('Dulce Ana ticket', $paperWidth, $paperHeight)
  $document.DefaultPageSettings.Margins = [System.Drawing.Printing.Margins]::new(0,0,0,0)
  $script:sourceOffset = 0
  $handler = {
    param($sender,$event)
    $bounds = $event.PageSettings.PrintableArea
    $destWidth = [single][Math]::Min($paperWidth, $bounds.Width)
    $scale = $destWidth / $image.Width
    $sourceHeight = [int][Math]::Min($image.Height - $script:sourceOffset, [Math]::Floor($bounds.Height / $scale))
    if ($sourceHeight -le 0) { throw 'El papel configurado no tiene área imprimible.' }
    $destination = [System.Drawing.RectangleF]::new(0,0,$destWidth, [single]($sourceHeight*$scale))
    $source = [System.Drawing.RectangleF]::new(0,$script:sourceOffset,$image.Width,$sourceHeight)
    # Preserve fine text and QR edges when the driver resizes the high-resolution ticket.
    $event.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $event.Graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $event.Graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $event.Graphics.DrawImage($image,$destination,$source,[System.Drawing.GraphicsUnit]::Pixel)
    $script:sourceOffset += $sourceHeight
    $event.HasMorePages = $script:sourceOffset -lt $image.Height
  }.GetNewClosure()
  $document.add_PrintPage($handler)
  $document.Print()
  '{"status":"queued","message":"Ticket enviado a la cola de impresión."}'
} finally { $document.Dispose(); $image.Dispose() }
