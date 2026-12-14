# Opens Documentation\SRS\RefactorIQ_SRS.docx in Microsoft Word, updates the table of contents, the lists of
# figures and tables and every other field, saves the document and exports it as PDF with heading bookmarks.
# Prints the page counts of both files. Needs a local installation of Microsoft Word.
#
#   -SkipPdf          update and save the document only
#   -PreviewFolder x  additionally write every page as page-NNN.png into folder x (for a visual check;
#                     the images come from Word's own layout and do not need a printer)
#
# Word asks the Windows print spooler for the page metrics when it exports a PDF. If the spooler does not answer
# (for example while the default printer is a network printer that cannot be reached), the export never returns.
# The script therefore asks the spooler first and, without an answer, updates the document only and says so.
[CmdletBinding()]
param(
    [string]$Document,
    [switch]$SkipPdf,
    [string]$PreviewFolder,
    [int]$SpoolerTimeoutSeconds = 120
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Document) { $Document = Join-Path $here '..\..\..\Documentation\SRS\RefactorIQ_SRS.docx' }
$docx = (Resolve-Path $Document).Path
$pdf = [System.IO.Path]::ChangeExtension($docx, '.pdf')

$wdExportFormatPdf = 17
$wdExportCreateHeadingBookmarks = 1
$wdStatisticPages = 2
$wdPrintView = 3
$wdDoNotSaveChanges = 0

function Test-PrintSpooler([int]$seconds) {
    # Asks for the default printer in a separate process, because a spooler that hangs cannot be interrupted in-process.
    $probe = Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -PassThru -ArgumentList '-NoProfile', '-Command',
        'Add-Type -AssemblyName System.Drawing; [void](New-Object System.Drawing.Printing.PrinterSettings).IsValid'
    if ($probe.WaitForExit($seconds * 1000)) { return $true }
    Stop-Process -Id $probe.Id -Force
    return $false
}

function Save-PagePreviews($doc, [string]$folder) {
    Add-Type -AssemblyName System.Drawing
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    Get-ChildItem -Path $folder -Filter 'page-*.png' | Remove-Item
    $doc.ActiveWindow.View.Type = $wdPrintView
    $pages = $doc.ActiveWindow.ActivePane.Pages
    for ($number = 1; $number -le $pages.Count; $number++) {
        $bytes = [byte[]]$pages.Item($number).EnhMetaFileBits
        $stream = New-Object System.IO.MemoryStream(, $bytes)
        $metafile = New-Object System.Drawing.Imaging.Metafile($stream)
        $landscape = $metafile.Width -gt $metafile.Height
        $width = if ($landscape) { 1403 } else { 992 }
        $height = if ($landscape) { 992 } else { 1403 }
        $bitmap = New-Object System.Drawing.Bitmap($width, $height)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.Clear([System.Drawing.Color]::White)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.DrawImage($metafile, 0, 0, $width, $height)
        $bitmap.Save((Join-Path $folder ('page-{0:000}.png' -f $number)), [System.Drawing.Imaging.ImageFormat]::Png)
        $graphics.Dispose(); $bitmap.Dispose(); $metafile.Dispose(); $stream.Dispose()
    }
    Write-Host ("Page previews       : {0} in {1}" -f $pages.Count, $folder)
}

$exportPdf = -not $SkipPdf
$spoolerFailed = $false
if ($exportPdf -and -not (Test-PrintSpooler $SpoolerTimeoutSeconds)) {
    Write-Warning 'The Windows print spooler does not answer, so Word cannot export a PDF now. The document is updated and saved only.'
    Write-Warning 'Restart the "Print Spooler" service (or the computer) and run this script again.'
    $exportPdf = $false
    $spoolerFailed = $true
}

$word = New-Object -ComObject Word.Application
$wordProcessId = (Get-Process WINWORD | Sort-Object StartTime | Select-Object -Last 1).Id
try {
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $doc = $word.Documents.Open($docx, $false, $false, $false)
    Write-Host 'Document opened.'
    # Two rounds: the first one fills the tables, which moves the pages; the second one corrects the page numbers.
    foreach ($round in 1..2) {
        $doc.Fields.Update() | Out-Null
        foreach ($table in $doc.TablesOfContents) { $table.Update() }
        foreach ($table in $doc.TablesOfFigures) { $table.Update() }
        $doc.Repaginate()
    }
    foreach ($section in $doc.Sections) {
        foreach ($part in @($section.Headers, $section.Footers)) {
            foreach ($item in $part) { $item.Range.Fields.Update() | Out-Null }
        }
    }
    # Counted in the text of the whole document: asking every field for its result takes minutes over COM.
    $broken = ([regex]::Matches($doc.Content.Text, 'Error! ')).Count
    $doc.Save()
    Write-Host 'Fields updated, document saved.'

    Write-Host ("DOCX pages          : {0}" -f $doc.ComputeStatistics($wdStatisticPages))
    Write-Host ("Fields with errors  : {0}" -f $broken)
    Write-Host ("Tables of contents  : {0}; lists of figures/tables: {1}" -f $doc.TablesOfContents.Count, $doc.TablesOfFigures.Count)
    Write-Host ("Tables in document  : {0}; inline pictures: {1}" -f $doc.Tables.Count, $doc.InlineShapes.Count)

    if ($PreviewFolder) { Save-PagePreviews $doc $PreviewFolder }

    if ($exportPdf) {
        if (Test-Path $pdf) { Remove-Item $pdf }
        $doc.ExportAsFixedFormat($pdf, $wdExportFormatPdf, $false, 0, 0, 1, 1, 0, $true, $true, $wdExportCreateHeadingBookmarks, $true, $true, $false)
        Write-Host 'PDF exported.'
    }
    # Everything is saved and exported at this point. Word sometimes drops the automation connection after a
    # long export, so a failing Close must not turn a finished run into an error.
    try { $doc.Close($wdDoNotSaveChanges) } catch { Write-Verbose "Close: $($_.Exception.Message)" }
}
finally {
    try { $word.Quit() } catch { Write-Verbose "Quit: $($_.Exception.Message)" }
    try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null } catch { Write-Verbose 'Word was already released.' }
    # Only the Word instance this script started is stopped, and only if it did not leave on its own.
    $left = Get-Process -Id $wordProcessId -ErrorAction SilentlyContinue
    if ($left -and $left.ProcessName -eq 'WINWORD' -and -not $left.WaitForExit(15000)) { Stop-Process -Id $wordProcessId -Force -ErrorAction SilentlyContinue }
}

Write-Host ("DOCX                : {0} ({1:N1} MB)" -f $docx, ((Get-Item $docx).Length / 1MB))
if ($exportPdf) {
    # The page count of the PDF is read from the file itself, independently of Word.
    $text = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($pdf))
    Write-Host ("PDF pages           : {0}" -f ([regex]::Matches($text, '/Type\s*/Page(?![s])')).Count)
    Write-Host ("PDF                 : {0} ({1:N1} MB)" -f $pdf, ((Get-Item $pdf).Length / 1MB))
}
if ($spoolerFailed) { exit 2 }
