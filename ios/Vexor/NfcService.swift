import Foundation
import Combine
import CoreNFC

/// 13.56MHz HF RFID / NFC Wristband Reader using Apple CoreNFC.
public final class NfcService: NSObject, ObservableObject, NFCNDEFReaderSessionDelegate {
    private var session: NFCNDEFReaderSession?
    @Published public private(set) var lastTagId: String = ""
    public var onTagScanned: ((String) -> Void)?

    public func beginScan() {
        guard NFCNDEFReaderSession.readingAvailable else { return }
        session = NFCNDEFReaderSession(delegate: self, queue: nil, invalidateAfterFirstRead: true)
        session?.alertMessage = "Hold Vexor RFID wristband near the top of your iPhone."
        session?.begin()
    }

    public func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        self.session = nil
    }

    public func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {
        for msg in messages {
            for record in msg.records {
                if let text = String(data: record.payload.dropFirst(3), encoding: .utf8), !text.isEmpty {
                    DispatchQueue.main.async {
                        self.lastTagId = text
                        self.onTagScanned?(text)
                    }
                    return
                }
            }
        }
    }
}
