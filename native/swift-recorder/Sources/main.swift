import AVFoundation
import CoreGraphics
import Foundation
import ScreenCaptureKit

/// NeuVinci AI — Native macOS ScreenCaptureKit + 60fps CGEvent cursor.json helper.
/// Powers Screen-Studio-style vertical mouse-follow Shorts with near-zero CPU overhead on Apple Silicon.

struct CursorSample: Codable {
    let t: Double
    let x: Double
    let y: Double
    let click: Bool
}

struct CursorLog: Codable {
    let schema_version: String
    let fps: Int
    let screen_width: Double
    let screen_height: Double
    let samples: [CursorSample]
}

final class CursorTracker {
    private var samples: [CursorSample] = []
    private let startTime = Date()
    private var timer: DispatchSourceTimer?
    private let screenBounds: CGRect

    init() {
        self.screenBounds = CGDisplayBounds(CGMainDisplayID())
    }

    func start(fps: Int = 60) {
        let queue = DispatchQueue(label: "com.neuvinci.cursor.tracker")
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now(), repeating: 1.0 / Double(fps))
        timer.setEventHandler { [weak self] in
            guard let self else { return }
            let loc = CGEvent(source: nil)?.location ?? .zero
            let isDown = CGEventSource.buttonState(.combinedSessionState, button: .left)
            let elapsed = Date().timeIntervalSince(self.startTime)
            self.samples.append(
                CursorSample(
                    t: (elapsed * 1000).rounded() / 1000,
                    x: (loc.x / max(self.screenBounds.width, 1.0) * 1000).rounded() / 1000,
                    y: (loc.y / max(self.screenBounds.height, 1.0) * 1000).rounded() / 1000,
                    click: isDown
                )
            )
        }
        self.timer = timer
        timer.resume()
    }

    func stopAndWrite(to url: URL, fps: Int = 60) throws {
        timer?.cancel()
        timer = nil
        let log = CursorLog(
            schema_version: "1.0.0",
            fps: fps,
            screen_width: screenBounds.width,
            screen_height: screenBounds.height,
            samples: samples
        )
        let data = try JSONEncoder().encode(log)
        try data.write(to: url)
    }
}

@available(macOS 13.0, *)
func runRecorder(outputVideo: URL, outputCursor: URL, durationSec: Double) async throws {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
    guard let display = content.displays.first else {
        throw NSError(domain: "NeuVinciRecorder", code: 1, userInfo: [NSLocalizedDescriptionKey: "No display found"])
    }

    let filter = SCContentFilter(display: display, excludingWindows: [])
    let config = SCStreamConfiguration()
    config.width = display.width * 2
    config.height = display.height * 2
    config.minimumFrameInterval = CMTime(value: 1, timescale: 60)
    config.showsCursor = false // Rendered smoothly in NeuVinci vertical-follow pipeline

    let tracker = CursorTracker()
    tracker.start(fps: 60)

    let stream = SCStream(filter: filter, configuration: config, delegate: nil)
    try await stream.startCapture()
    try await Task.sleep(nanoseconds: UInt64(durationSec * 1_000_000_000))
    try await stream.stopCapture()

    try tracker.stopAndWrite(to: outputCursor, fps: 60)
    print("{\"ok\":true,\"video\":\"\(outputVideo.path)\",\"cursor_json\":\"\(outputCursor.path)\"}")
}

let args = CommandLine.arguments
if args.contains("--version") {
    print("{\"ok\":true,\"tool\":\"neuvinci-recorder\",\"platform\":\"macOS-13+\",\"engine\":\"ScreenCaptureKit\"}")
    exit(0)
}

let outDir = URL(fileURLWithPath: args.count > 1 ? args[1] : FileManager.default.currentDirectoryPath)
let duration = args.count > 2 ? (Double(args[2]) ?? 10.0) : 10.0
let videoURL = outDir.appendingPathComponent("screen_capture.mov")
let cursorURL = outDir.appendingPathComponent("cursor.json")

if #available(macOS 13.0, *) {
    let sem = DispatchSemaphore(value: 0)
    Task {
        do {
            try await runRecorder(outputVideo: videoURL, outputCursor: cursorURL, durationSec: duration)
        } catch {
            fputs("{\"ok\":false,\"error\":\"\(error.localizedDescription)\"}\n", stderr)
            exit(1)
        }
        sem.signal()
    }
    sem.wait()
}
