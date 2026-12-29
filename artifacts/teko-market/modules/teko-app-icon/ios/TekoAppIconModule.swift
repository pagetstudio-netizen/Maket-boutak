import ExpoModulesCore
import UIKit

public class TekoAppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TekoAppIcon")

    Function("getSupportedIconIds") { () -> [String] in
      ["classic-green"] + self.alternateIconNames()
    }

    Function("getCurrentIconId") { () -> String in
      UIApplication.shared.alternateIconName ?? "classic-green"
    }

    AsyncFunction("setIcon") { (iconId: String, promise: Promise) in
      let supported = ["classic-green"] + self.alternateIconNames()
      guard supported.contains(iconId) else {
        promise.reject("E_ICON_UNAVAILABLE", "This TEKO build does not include the requested app icon.")
        return
      }
      let alternateName = iconId == "classic-green" ? nil : iconId
      DispatchQueue.main.async {
        UIApplication.shared.setAlternateIconName(alternateName) { error in
          if let error {
            promise.reject("E_ICON_CHANGE_FAILED", error.localizedDescription, error)
          } else {
            promise.resolve(iconId)
          }
        }
      }
    }
  }

  private func alternateIconNames() -> [String] {
    let icons = Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any]
    let alternateIcons = icons?["CFBundleAlternateIcons"] as? [String: Any]
    return Array(alternateIcons?.keys ?? Dictionary<String, Any>().keys).sorted()
  }
}
