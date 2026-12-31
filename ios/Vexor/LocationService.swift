import Foundation
import Combine
import CoreLocation

/// Adaptive Low-Frequency / High-Frequency CoreLocation manager for iOS battery preservation.
public final class LocationService: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()

    @Published public private(set) var powerMode: String = "low"
    @Published public private(set) var lastLocation: CLLocation?
    public var onLocationUpdate: ((Double, Double, Double) -> Void)?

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
            manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            manager.distanceFilter = 25
            manager.pausesLocationUpdatesAutomatically = true
            manager.startUpdatingLocation()
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        lastLocation = loc
        onLocationUpdate?(loc.coordinate.latitude, loc.coordinate.longitude, max(1.0, loc.horizontalAccuracy))
    }
}
