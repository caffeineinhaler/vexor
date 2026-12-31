// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Vexor",
    platforms: [
        .iOS(.v16)
    ],
    products: [
        .library(
            name: "VexorServices",
            targets: ["VexorServices"]
        )
    ],
    targets: [
        .target(
            name: "VexorServices",
            path: "Vexor",
            exclude: [
                "Info.plist",
                "VexorApp.swift",
                "ContentView.swift",
                "Assets.xcassets",
                "Vexor-Bridging-Header.h",
                "VexorCoreBridge.swift",
                "www"
            ]
        )
    ]
)
