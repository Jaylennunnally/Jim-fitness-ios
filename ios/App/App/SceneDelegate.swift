import UIKit
import WebKit
import Capacitor

// iOS 27 refuses to launch apps built with the iOS 27 SDK unless they adopt
// UIScene. Main.storyboard still installs CAPBridgeViewController through
// UISceneStoryboardFile, so this delegate must not create a second window.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?
    private var pullToRefresh: UIRefreshControl?
    private var didInstallPullToRefresh = false

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        if window == nil {
            window = windowScene.windows.first
        }

        for context in connectionOptions.urlContexts {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: [:])
        }
        for activity in connectionOptions.userActivities {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: activity, restorationHandler: { _ in })
        }

        DispatchQueue.main.async { [weak self] in
            self?.installPullToRefresh()
        }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        installPullToRefresh()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: [:])
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }

    /// Capacitor turns WKWebView bounce off, which disables UIRefreshControl.
    /// Turn bounce back on against the navy background and attach the control.
    private func installPullToRefresh(attempt: Int = 0) {
        guard let webView = bridgeWebView() else {
            if attempt < 12 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in
                    self?.installPullToRefresh(attempt: attempt + 1)
                }
            }
            return
        }

        let navy = UIColor(red: 10.0 / 255.0, green: 17.0 / 255.0, blue: 40.0 / 255.0, alpha: 1)
        webView.backgroundColor = navy
        webView.scrollView.backgroundColor = navy
        webView.scrollView.bounces = true
        webView.scrollView.alwaysBounceVertical = true

        if didInstallPullToRefresh { return }

        let refresh = UIRefreshControl()
        refresh.tintColor = UIColor(red: 142.0 / 255.0, green: 203.0 / 255.0, blue: 255.0 / 255.0, alpha: 1)
        refresh.addTarget(self, action: #selector(handlePullToRefresh(_:)), for: .valueChanged)
        webView.scrollView.refreshControl = refresh
        pullToRefresh = refresh

        let flag = WKUserScript(
            source: "window.__jimNativeRefresh=true;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        webView.configuration.userContentController.addUserScript(flag)
        webView.evaluateJavaScript("window.__jimNativeRefresh=true;", completionHandler: nil)
        didInstallPullToRefresh = true
    }

    @objc private func handlePullToRefresh(_ sender: UIRefreshControl) {
        let started = Date()
        let script = """
        if (window.jimNative && window.jimNative.refresh) {
          return window.jimNative.refresh();
        }
        var button = document.getElementById('ref');
        if (button) button.click();
        return null;
        """
        guard let webView = bridgeWebView() else {
            sender.endRefreshing()
            return
        }
        webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { _ in
            let elapsed = Date().timeIntervalSince(started)
            let wait = max(0, 0.45 - elapsed)
            DispatchQueue.main.asyncAfter(deadline: .now() + wait) {
                sender.endRefreshing()
            }
        }
    }

    private func bridgeWebView() -> WKWebView? {
        if window == nil, let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene {
            window = scene.windows.first
        }
        return (window?.rootViewController as? CAPBridgeViewController)?.webView
    }

}
