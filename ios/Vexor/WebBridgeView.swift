import SwiftUI
import WebKit

/// Serves bundled offline Vexor web assets from `Bundle.main/www` over `vexor://localhost/`
/// with strict MIME types and CORS headers so ES modules work offline with zero server dependency.
final class VexorSchemeHandler: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: "VexorScheme", code: 400))
            return
        }

        var relPath = url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if relPath.isEmpty {
            relPath = "index.html"
        }

        guard let wwwRoot = Bundle.main.resourceURL?.appendingPathComponent("www") else {
            urlSchemeTask.didFailWithError(NSError(domain: "VexorScheme", code: 404))
            return
        }

        var targetURL = wwwRoot.appendingPathComponent(relPath)
        if !FileManager.default.fileExists(atPath: targetURL.path) {
            targetURL = wwwRoot.appendingPathComponent("index.html")
        }

        guard let data = try? Data(contentsOf: targetURL) else {
            urlSchemeTask.didFailWithError(NSError(domain: "VexorScheme", code: 404))
            return
        }

        let headers: [String: String] = [
            "Content-Type": mimeType(for: targetURL.pathExtension.lowercased()),
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            "Access-Control-Allow-Headers": "*",
            "Cache-Control": "no-cache"
        ]

        if let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) {
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func mimeType(for ext: String) -> String {
        switch ext {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "json", "webmanifest": return "application/json; charset=utf-8"
        case "png": return "image/png"
        default: return "application/octet-stream"
        }
    }
}

struct WebBridgeView: UIViewRepresentable {
    let urlString: String
    @ObservedObject var locationService: LocationService
    @ObservedObject var nfcService: NfcService
    @ObservedObject var meshService: MeshRelayService

    func makeCoordinator() -> Coordinator {
        Coordinator(locationService: locationService, nfcService: nfcService, meshService: meshService)
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        let prefs = WKWebpagePreferences()
        prefs.allowsContentJavaScript = true
        config.defaultWebpagePreferences = prefs
        config.setURLSchemeHandler(VexorSchemeHandler(), forURLScheme: "vexor")
        config.userContentController.add(context.coordinator, name: "vexorNative")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.035, green: 0.035, blue: 0.059, alpha: 1)
        context.coordinator.webView = webView
        context.coordinator.wireNativeCallbacks()
        locationService.requestPermissionIfNeeded()

        if let url = URL(string: urlString) {
            webView.load(URLRequest(url: url))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        if let url = URL(string: urlString), uiView.url?.absoluteString != urlString {
            uiView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKScriptMessageHandler {
        weak var webView: WKWebView?
        let locationService: LocationService
        let nfcService: NfcService
        let meshService: MeshRelayService

        init(locationService: LocationService, nfcService: NfcService, meshService: MeshRelayService) {
            self.locationService = locationService
            self.nfcService = nfcService
            self.meshService = meshService
        }

        func wireNativeCallbacks() {
            locationService.onLocationUpdate = { [weak self] lat, lng, acc in
                DispatchQueue.main.async {
                    self?.webView?.evaluateJavaScript("window.__vexorNativeGps?.(\(lat), \(lng), \(acc));")
                }
            }
            nfcService.onTagScanned = { [weak self] tag in
                let escaped = tag.replacingOccurrences(of: "'", with: "\\'")
                DispatchQueue.main.async {
                    self?.webView?.evaluateJavaScript("window.__vexorNativeNfc?.('\(escaped)');")
                }
            }
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any],
                  let action = body["action"] as? String else { return }

            if action == "setPowerProfile", let mode = body["mode"] as? String {
                locationService.configurePowerMode(mode)
            } else if action == "relayMeshPacket",
                      let packet = body["packet"],
                      let data = try? JSONSerialization.data(withJSONObject: packet),
                      let json = String(data: data, encoding: .utf8) {
                meshService.broadcast(jsonString: json)
            }
        }
    }
}
