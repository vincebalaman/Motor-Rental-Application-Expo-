import Foundation
import CoreGraphics
import ImageIO

let args = CommandLine.arguments
guard args.count == 3 else {
    print("Usage: swift scripts/generate-app-icon.swift <source-png> <output-png>")
    exit(1)
}
let sourceURL = URL(fileURLWithPath: args[1])
let outputURL = URL(fileURLWithPath: args[2])
let side = 1024
let logoSide = 860
let space = CGColorSpaceCreateDeviceRGB()
guard let source = CGImageSourceCreateWithURL(sourceURL as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
      let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else {
    fatalError("Unable to decode source logo or prepare icon")
}
context.setFillColor(CGColor(red: 242.0/255, green: 239.0/255, blue: 230.0/255, alpha: 1))
context.fill(CGRect(x: 0, y: 0, width: side, height: side))
context.interpolationQuality = .high
let inset = (side - logoSide) / 2
context.draw(image, in: CGRect(x: inset, y: inset, width: logoSide, height: logoSide))
guard let result = context.makeImage(), let destination = CGImageDestinationCreateWithURL(outputURL as CFURL, "public.png" as CFString, 1, nil) else { fatalError("Unable to write icon") }
CGImageDestinationAddImage(destination, result, nil)
guard CGImageDestinationFinalize(destination) else { fatalError("Icon encoding failed") }
print("Created opaque 1024 × 1024 icon")
