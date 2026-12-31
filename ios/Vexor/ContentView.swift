import SwiftUI

struct ContentView: View {
    @AppStorage("vexor_server_url") private var serverUrl: String = "https://vexor-web.pages.dev"
    @StateObject private var locationService = LocationService()
    @StateObject private var nfcService = NfcService()
    @StateObject private var meshService = MeshRelayService()
    @State private var showSetupSheet = false
    @State private var draftUrl = ""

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
                Text("Vexor · \(locationService.powerMode.uppercased()) RF · Mesh \(meshService.connectedPeers.count)")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.9))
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
        .sheet(isPresented: $showSetupSheet) {
            NavigationStack {
                Form {
                    Section("Deployment URL") {
                        TextField("https://vexor-web.pages.dev", text: $draftUrl)
                            .keyboardType(.URL)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                    }
                }
                .navigationTitle("Vexor Edge Endpoint")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { showSetupSheet = false }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save") {
                            let trimmed = draftUrl.trimmingCharacters(in: .whitespacesAndNewlines)
                            if !trimmed.isEmpty {
                                serverUrl = trimmed.hasPrefix("http") ? trimmed : "https://\(trimmed)"
                            }
                            showSetupSheet = false
                        }
                    }
                }
            }
        }
    }
}
