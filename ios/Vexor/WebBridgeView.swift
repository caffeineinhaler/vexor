import SwiftUI
import WebKit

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
        config.userContentController.add(context.coordinator, name: "vexorNative")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.035, green: 0.035, blue: 0.059, alpha: 1)
        context.coordinator.webView = webView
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
