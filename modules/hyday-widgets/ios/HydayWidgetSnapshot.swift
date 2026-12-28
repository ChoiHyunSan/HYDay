import Foundation

/// Shared Codable snapshot contract matching `src/services/widgets/widgetTypes.ts`.
/// Ready to be included directly in a future iOS WidgetKit Extension target sharing
/// the `group.app.daytwo.mobile.widgets` App Group.
public struct HydayWidgetScheduleItem: Codable, Hashable, Identifiable {
  public let id: String
  public let title: String
  public let date: String
  public let endDate: String
  public let fill: String
  public let ink: String
}

public struct HydayWidgetSnapshot: Codable, Hashable {
  public static let appGroupIdentifier = "group.app.daytwo.mobile.widgets"
  public static let storageKey = "snapshot_json"

  public let schemaVersion: Int
  public let coupleName: String
  public let firstDay: String
  public let includeFirstDay: Bool
  public let sharedBubble: String
  public let schedules: [HydayWidgetScheduleItem]
  public let stickers: [String: String]
  public let holidays: [String: String]

  public static func loadFromSharedDefaults(suiteName: String = appGroupIdentifier) -> HydayWidgetSnapshot? {
    let defaults = UserDefaults(suiteName: suiteName) ?? UserDefaults.standard
    guard let raw = defaults.string(forKey: storageKey),
          let data = raw.data(using: .utf8) else {
      return nil
    }
    return try? JSONDecoder().decode(HydayWidgetSnapshot.self, from: data)
  }
}
