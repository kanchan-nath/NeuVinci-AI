import CoreImage
import Foundation
import Vision

/// NeuVinci AI — Native Apple Vision Subject Cutout (`VNGeneratePersonSegmentationRequest`).
/// Runs on Apple Neural Engine with 0 MB external model weights.
/// Powers text-behind-person Shorts and smart circular facecam cutouts.

func runPersonCutout(inputPath: String, outputPath: String) throws {
    let inputURL = URL(fileURLWithPath: inputPath)
    guard let ciInput = CIImage(contentsOf: inputURL) else {
        throw NSError(domain: "NeuVinciVisionCutout", code: 1, userInfo: [NSLocalizedDescriptionKey: "Unable to read input image"])
    }

    let request = VNGeneratePersonSegmentationRequest()
    request.qualityLevel = .accurate
    request.outputPixelFormat = kCVPixelFormatType_OneComponent8

    let handler = VNImageRequestHandler(ciImage: ciInput, options: [:])
    try handler.perform([request])

    guard let maskBuffer = request.results?.first?.pixelBuffer else {
        throw NSError(domain: "NeuVinciVisionCutout", code: 2, userInfo: [NSLocalizedDescriptionKey: "No person mask generated"])
    }

    var maskImage = CIImage(cvPixelBuffer: maskBuffer)
    let scaleX = ciInput.extent.width / maskImage.extent.width
    let scaleY = ciInput.extent.height / maskImage.extent.height
    maskImage = maskImage.transformed(by: CGAffineTransform(scaleX: scaleX, y: scaleY))

    let transparentBg = CIImage(color: CIColor(red: 0, green: 0, blue: 0, alpha: 0)).cropped(to: ciInput.extent)
    let blend = CIFilter(name: "CIBlendWithMask", parameters: [
        kCIInputImageKey: ciInput,
        kCIInputBackgroundImageKey: transparentBg,
        kCIInputMaskImageKey: maskImage,
    ])!

    guard let outputCI = blend.outputImage else {
        throw NSError(domain: "NeuVinciVisionCutout", code: 3, userInfo: [NSLocalizedDescriptionKey: "Mask blend failed"])
    }

    let context = CIContext(options: nil)
    let outURL = URL(fileURLWithPath: outputPath)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    try context.writePNGRepresentation(of: outputCI, to: outURL, format: .RGBA8, colorSpace: colorSpace, options: [:])
    print("{\"ok\":true,\"input\":\"\(inputPath)\",\"output\":\"\(outputPath)\",\"engine\":\"AppleVision-ANE\"}")
}

let args = CommandLine.arguments
if args.contains("--version") {
    print("{\"ok\":true,\"tool\":\"neuvinci-vision-cutout\",\"engine\":\"VNGeneratePersonSegmentationRequest\",\"weights_mb\":0}")
    exit(0)
}

guard args.count >= 3 else {
    fputs("Usage: neuvinci-vision-cutout <input_image> <output_rgba.png>\n", stderr)
    exit(1)
}

do {
    try runPersonCutout(inputPath: args[1], outputPath: args[2])
} catch {
    fputs("{\"ok\":false,\"error\":\"\(error.localizedDescription)\"}\n", stderr)
    exit(1)
}
