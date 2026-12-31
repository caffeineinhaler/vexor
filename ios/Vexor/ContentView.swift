import SwiftUI

struct ContentView: View {
    private static let bundledOfflineUrl = "vexor://localhost/index.html"
    @AppStorage("vexor_server_url") private var serverUrl: String = ContentView.bundledOfflineUrl
    @StateObject private var locationService = LocationService()
    @StateObject private var nfcService = NfcService()
    @StateObject private var meshService = MeshRelayService()
    @State private var showSetupSheet = false
    @State private var draftUrl = ""
    @State private var rustCoreVerified = false

    var body: some View {
        ZStack(alignment: .top) {
            Color(red: 0.035, green: 0.035, blue: 0.059)
                .ignoresSafeArea()

            WebBridgeView(
                urlString: serverUrl,
                locationService: locationService,
                nfcService: nfcService,
                meshService: meshService
            )
            .ignoresSafeArea(edges: .bottom)

            HStack(spacing: 10) {
                Circle()
                    .fill(locationService.powerMode == "high" ? Color.red : Color.green)
                    .frame(width: 8, height: 8)
                Text("Vexor\(rustCoreVerified ? " Core" : "") · \(locationService.powerMode.uppercased()) RF · Mesh \(meshService.connectedPeers.count)")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.92))
                Spacer()
                Button("NFC") {
                    nfcService.beginScan()
                }
                .font(.caption2.weight(.bold))
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(.ultraThinMaterial, in: Capsule())

                Button("URL") {
                    draftUrl = serverUrl
                    showSetupSheet = true
                }
                .font(.caption2.weight(.bold))
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(.ultraThinMaterial, in: Capsule())
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(.ultraThinMaterial)
        }
        .onAppear {
            let mode = VexorCoreBridge.selectPowerMode(
                batteryPct: 80,
                isCharging: false,
                zoneDensityPct: 20,
                sosActive: false
            )
            rustCoreVerified = !mode.isEmpty
        }
        .sheet(isPresented: $showSetupSheet) {
            NavigationStack {
                Form {
                    Section("Endpoint Source") {
                        TextField("https://vexor-web.pages.dev", text: $draftUrl)
                            .keyboardType(.URL)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                        Button("Use Built-in Offline App (Zero-Cell Safe)") {
                            draftUrl = ContentView.bundledOfflineUrl
                        }
                    }
                }
                .navigationTitle("Vexor Endpoint")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { showSetupSheet = false }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save") {
                            let trimmed = draftUrl.trimmingCharacters(in: .whitespacesAndNewlines)
                            if !trimmed.isEmpty {
                                serverUrl = (trimmed.hasPrefix("http") || trimmed.hasPrefix("vexor://"))
                                    ? trimmed
                                    : "https://\(trimmed)"
                            }
                            showSetupSheet = false
                        }
                    }
                }
            }
        }
    }
}
