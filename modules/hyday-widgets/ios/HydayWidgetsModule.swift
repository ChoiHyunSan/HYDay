import ExpoModulesCore
import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif

public class HydayWidgetsModule: Module {
  private var sharedDefaults: UserDefaults {
    UserDefaults(suiteName: HydayWidgetSnapshot.appGroupIdentifier) ?? UserDefaults.standard
  }

  private func reloadWidgetTimelines() {
    #if canImport(WidgetKit)
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
    #endif
  }

  public func definition() -> ModuleDefinition {
    Name("HydayWidgets")

    AsyncFunction("setSnapshot") { (json: String) in
      self.sharedDefaults.set(json, forKey: HydayWidgetSnapshot.storageKey)
      self.sharedDefaults.synchronize()
      self.reloadWidgetTimelines()
    }

    AsyncFunction("clearSnapshot") {
      self.sharedDefaults.removeObject(forKey: HydayWidgetSnapshot.storageKey)
      self.sharedDefaults.synchronize()
      self.reloadWidgetTimelines()
    }

    AsyncFunction("getSnapshot") { () -> String? in
      return self.sharedDefaults.string(forKey: HydayWidgetSnapshot.storageKey)
    }
  }
}
