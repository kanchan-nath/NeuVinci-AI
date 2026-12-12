// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "neuvinci-recorder",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "neuvinci-recorder", targets: ["NeuVinciRecorder"])
    ],
    targets: [
        .executableTarget(
            name: "NeuVinciRecorder",
            path: "Sources"
        )
    ]
)
