import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

// Renders the Lahlah Drama icon in the LahLah family style (same paper, white disc and ember ring
// as LahLah Voice's scripts/make_icon.swift): the drama masks in the ring, centred.
// Usage: swift scripts/make_icon.swift <output.png> [--rounded]
// App Store icons must be opaque and square. The macOS icon gets its own rounded shape.

let arguments = CommandLine.arguments
let output = URL(fileURLWithPath: arguments[1])
let rounded = arguments.contains("--rounded")
let size = 1024
let side = CGFloat(size)

let space = CGColorSpace(name: CGColorSpace.sRGB)!
let alpha: CGImageAlphaInfo = rounded ? .premultipliedLast : .noneSkipLast
let context = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: space,
    bitmapInfo: alpha.rawValue)!

func color(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1) -> CGColor {
    CGColor(colorSpace: space, components: [r, g, b, a])!
}

let ink = color(0.11, 0.106, 0.098)
let ember = color(0.91, 0.455, 0.231)

if rounded {
    // macOS icon grid: 824pt shape centred in the 1024pt canvas.
    let inset: CGFloat = 100
    let rect = CGRect(x: inset, y: inset, width: side - 2 * inset, height: side - 2 * inset)
    context.addPath(CGPath(roundedRect: rect, cornerWidth: 185, cornerHeight: 185, transform: nil))
    context.clip()
}

// Background: warm paper.
let background = CGGradient(
    colorsSpace: space,
    colors: [color(0.985, 0.978, 0.958), color(0.925, 0.912, 0.878)] as CFArray,
    locations: [0, 1])!
context.drawLinearGradient(
    background, start: CGPoint(x: 0, y: side), end: CGPoint(x: side, y: 0), options: [])

// Everything below is drawn on a 1024 grid, scaled down to fit the macOS shape.
if rounded {
    context.translateBy(x: side / 2, y: side / 2)
    context.scaleBy(x: 0.8, y: 0.8)
    context.translateBy(x: -side / 2, y: -side / 2)
}

let ringCentre = CGPoint(x: 512, y: 512)
let ringRadius: CGFloat = 340

// The white disc, with a soft shadow.
context.saveGState()
context.setShadow(offset: CGSize(width: 0, height: -20), blur: 56, color: color(0, 0, 0, 0.2))
context.setFillColor(color(1, 1, 1))
context.addArc(center: ringCentre, radius: ringRadius, startAngle: 0, endAngle: .pi * 2, clockwise: false)
context.fillPath()
context.restoreGState()

// The ember ring.
context.setStrokeColor(ember)
context.setLineWidth(52)
context.addArc(center: ringCentre, radius: ringRadius - 26, startAngle: 0, endAngle: .pi * 2, clockwise: false)
context.strokePath()

// Drama: the two theatre masks. Tragedy sits behind in ember, comedy in front in ink.
func mask(_ cx: CGFloat, _ cy: CGFloat, _ tilt: CGFloat, fill: CGColor, happy: Bool) {
    context.saveGState()
    context.translateBy(x: cx, y: cy)
    context.rotate(by: tilt)
    // Face: a flat brow and a rounded chin.
    let face = CGMutablePath()
    face.move(to: CGPoint(x: -118, y: 128))
    face.addQuadCurve(to: CGPoint(x: 118, y: 128), control: CGPoint(x: 0, y: 168))
    face.addCurve(to: CGPoint(x: 0, y: -158), control1: CGPoint(x: 130, y: -30), control2: CGPoint(x: 86, y: -158))
    face.addCurve(to: CGPoint(x: -118, y: 128), control1: CGPoint(x: -86, y: -158), control2: CGPoint(x: -130, y: -30))
    face.closeSubpath()
    // A white edge keeps the two masks apart where they overlap.
    context.addPath(face)
    context.setStrokeColor(color(1, 1, 1))
    context.setLineWidth(30)
    context.strokePath()
    context.addPath(face)
    context.setFillColor(fill)
    context.fillPath()

    context.setStrokeColor(color(1, 1, 1))
    context.setFillColor(color(1, 1, 1))
    context.setLineCap(.round)
    context.setLineWidth(22)
    // Eyes: arched when happy, drooping when sad.
    for side in [CGFloat(-1), 1] {
        let eye = CGMutablePath()
        let x = side * 50
        eye.move(to: CGPoint(x: x - 27, y: happy ? 44 : (side < 0 ? 40 : 68)))
        eye.addQuadCurve(to: CGPoint(x: x + 27, y: happy ? 44 : (side < 0 ? 68 : 40)), control: CGPoint(x: x, y: happy ? 92 : 44))
        context.addPath(eye)
        context.strokePath()
    }
    // Mouth: a filled smile or frown.
    let mouth = CGMutablePath()
    if happy {
        mouth.move(to: CGPoint(x: -68, y: -30))
        mouth.addQuadCurve(to: CGPoint(x: 68, y: -30), control: CGPoint(x: 0, y: -56))
        mouth.addQuadCurve(to: CGPoint(x: -68, y: -30), control: CGPoint(x: 0, y: -158))
    } else {
        mouth.move(to: CGPoint(x: -60, y: -88))
        mouth.addQuadCurve(to: CGPoint(x: 60, y: -88), control: CGPoint(x: 0, y: 18))
        mouth.addQuadCurve(to: CGPoint(x: -60, y: -88), control: CGPoint(x: 0, y: -42))
    }
    mouth.closeSubpath()
    context.addPath(mouth)
    context.fillPath()
    context.restoreGState()
}
mask(ringCentre.x + 74, ringCentre.y + 48, -0.22, fill: ember, happy: false)
mask(ringCentre.x - 68, ringCentre.y - 36, 0.2, fill: ink, happy: true)

let image = context.makeImage()!
let destination = CGImageDestinationCreateWithURL(output as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(destination, image, nil)
CGImageDestinationFinalize(destination)
print("Wrote \(output.path)")
