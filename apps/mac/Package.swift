// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "ExpensesTracker",
    platforms: [.macOS(.v14)],
    targets: [
        .target(name: "TrackerCore"),
        .executableTarget(name: "ExpensesTracker", dependencies: ["TrackerCore"]),
        .testTarget(name: "TrackerCoreTests", dependencies: ["TrackerCore"]),
    ]
)
