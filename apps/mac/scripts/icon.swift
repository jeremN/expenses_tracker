// Draws the app icon: salmon paper, an ink rule and a serif euro sign.
import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for (points, scale) in [(16, 1), (16, 2), (32, 1), (32, 2), (128, 1), (128, 2), (256, 1), (256, 2), (512, 1), (512, 2)] {
    let pixels = points * scale, size = CGFloat(pixels)
    let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8, samplesPerPixel: 4,
                                  hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
    let ink = NSColor(srgbRed: 0.2, green: 0.19, blue: 0.18, alpha: 1)
    let tile = NSRect(x: size * 0.1, y: size * 0.1, width: size * 0.8, height: size * 0.8)
    NSColor(srgbRed: 1, green: 0.945, blue: 0.898, alpha: 1).setFill()
    NSBezierPath(roundedRect: tile, xRadius: size * 0.18, yRadius: size * 0.18).fill()
    ink.setFill()
    NSRect(x: size * 0.24, y: size * 0.74, width: size * 0.52, height: size * 0.035).fill()
    let descriptor = NSFont.systemFont(ofSize: size * 0.5, weight: .semibold).fontDescriptor.withDesign(.serif)!
    let text = NSAttributedString(string: "€", attributes: [.font: NSFont(descriptor: descriptor, size: size * 0.5)!, .foregroundColor: ink])
    text.draw(at: NSPoint(x: (size - text.size().width) / 2, y: size * 0.43 - text.size().height / 2))
    NSGraphicsContext.restoreGraphicsState()
    let name = "icon_\(points)x\(points)\(scale == 2 ? "@2x" : "").png"
    try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
}
