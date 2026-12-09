// macOS input for the throwaway demo window, which must be frontmost.
import AppKit
import ApplicationServices

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

let args = Array(CommandLine.arguments.dropFirst())
guard args.count >= 2, let pid = pid_t(args[0]),
      let app = NSRunningApplication(processIdentifier: pid) else {
    fail("usage: input <demo pid> activate | move/down/drag/up <x> <y>")
}
guard CGPreflightPostEventAccess() else { fail("Allow the recording shell in System Settings → Accessibility.") }

if args[1] == "activate" {
    guard app.activate() else { fail("Could not activate the demo Herdr window.") }
    exit(0)
}
let frontmost = NSWorkspace.shared.frontmostApplication?.processIdentifier
guard frontmost == pid else {
    fail("The demo Herdr window (PID \(pid)) is not frontmost (PID \(frontmost ?? 0)). Stop interacting with the desktop during capture.")
}

let types: [String: CGEventType] = ["move": .mouseMoved, "down": .leftMouseDown,
    "drag": .leftMouseDragged, "up": .leftMouseUp]
guard args.count == 4, let type = types[args[1]], let x = Double(args[2]), let y = Double(args[3]),
      (0..<1000).contains(x), (0..<625).contains(y),
      let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]],
      let window = windows.first(where: { $0[kCGWindowOwnerPID as String] as? Int32 == pid && $0[kCGWindowLayer as String] as? Int == 0 }),
      let bounds = window[kCGWindowBounds as String] as? [String: CGFloat],
      let left = bounds["X"], let top = bounds["Y"], let width = bounds["Width"], let height = bounds["Height"],
      abs(width / height - 1.6) < 0.02 else { fail("Expected a visible, windowed 16:10 demo window and valid mouse coordinates.") }
let point = CGPoint(x: left + x * width / 1000, y: top + y * height / 625)
guard let event = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: point, mouseButton: .left) else {
    fail("Cannot create a mouse event.")
}
if type == .leftMouseDown || type == .leftMouseUp { event.setIntegerValueField(.mouseEventClickState, value: 1) }
event.post(tap: .cghidEventTap)
