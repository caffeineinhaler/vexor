import Foundation
import CoreLocation

/// Adaptive Low-Frequency / High-Frequency CoreLocation manager for iOS battery preservation.
public final class LocationService: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()

    @Published public private(set) var powerMode: String = "low"
    @Published public private(set) var lastLocation: CLLocation?

    public override init() {
        super.init()
        manager.delegate = self
        manager.pausesLocationUpdatesAutomatically = true
        manager.activityType = .fitness
        configurePowerMode("low")
    }

    public func requestPermissionIfNeeded() {
        if manager.authorizationStatus == .notDetermined {
            manager.requestWhenInUseAuthorization()
        }
    }

    public func configurePowerMode(_ mode: String) {
        powerMode = mode
        if mode == "high" {
            // High-Frequency Tactical Mode: 1Hz multi-band GNSS + 1m filter
            manager.desiredAccuracy = kCLLocationAccuracyBestForNavigation
            manager.distanceFilter = 1
            manager.pausesLocationUpdatesAutomatically = false
            manager.startUpdatingLocation()
        } else if mode == "balanced" {
            manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
            manager.distanceFilter = 8
            manager.pausesLocationUpdatesAutomatically = true
            manager.startUpdatingLocation()
        } else {
            // Low-Frequency Eco Mode: 100m accuracy + battery-friendly updates
            manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            manager.distanceFilter = 25
            manager.pausesLocationUpdatesAutomatically = true
            manager.startUpdatingLocation()
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        lastLocation = locations.last
    }
}
