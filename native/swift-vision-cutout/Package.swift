// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "neuvinci-vision-cutout",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "neuvinci-vision-cutout", targets: ["NeuVinciVisionCutout"])
    ],
    targets: [
        .executableTarget(
            name: "NeuVinciVisionCutout",
            path: "Sources"
        )
    ]
)
