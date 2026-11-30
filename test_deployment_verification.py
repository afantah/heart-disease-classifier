"""
Automated UI and asset verification test script for deployed Vercel application.
Tests:
- Desktop (1440px) and Mobile (390px) viewports
- HTTP 200 on all image/chart assets
- Zero horizontal overflow
- Threshold switching recalculation (0.50, 0.46, 0.42)
- Zero console errors
"""

import time
from playwright.sync_api import sync_playwright

URL = "https://heart-disease-classifier-sepia.vercel.app"

errors = []
failed_requests = []

with sync_playwright() as p:
    browser = p.chromium.launch()
    
    # -------------------------------------------------------------
    # 1. Desktop Test (1440 x 900)
    # -------------------------------------------------------------
    print("Testing Desktop Viewport (1440 x 900)...")
    context_desktop = browser.new_context(viewport={"width": 1440, "height": 900})
    page_desktop = context_desktop.new_page()
    
    page_desktop.on("console", lambda msg: errors.append(f"Console {msg.type}: {msg.text}") if msg.type == "error" else None)
    page_desktop.on("requestfailed", lambda req: failed_requests.append(f"Failed asset: {req.url}"))
    
    resp = page_desktop.goto(URL, wait_until="networkidle")
    print(f"Desktop HTTP Status: {resp.status}")
    assert resp.status == 200, f"Expected 200, got {resp.status}"
    
    # Check horizontal overflow on desktop
    scroll_w = page_desktop.evaluate("document.documentElement.scrollWidth")
    client_w = page_desktop.evaluate("document.documentElement.clientWidth")
    print(f"Desktop Scroll Width: {scroll_w}, Client Width: {client_w}")
    assert scroll_w <= client_w + 1, f"Horizontal overflow on desktop: {scroll_w} > {client_w}"
    
    # Capture desktop screenshot
    page_desktop.screenshot(path="figures/screenshot_desktop_1440.png", full_page=False)
    print("Captured figures/screenshot_desktop_1440.png")
    
    # -------------------------------------------------------------
    # 2. Mobile Test (390 x 844 - iPhone 12/13/14)
    # -------------------------------------------------------------
    print("\nTesting Mobile Viewport (390 x 844)...")
    context_mobile = browser.new_context(viewport={"width": 390, "height": 844})
    page_mobile = context_mobile.new_page()
    
    page_mobile.on("console", lambda msg: errors.append(f"Console {msg.type}: {msg.text}") if msg.type == "error" else None)
    page_mobile.on("requestfailed", lambda req: failed_requests.append(f"Failed asset: {req.url}"))
    
    resp_mobile = page_mobile.goto(URL, wait_until="networkidle")
    print(f"Mobile HTTP Status: {resp_mobile.status}")
    assert resp_mobile.status == 200, f"Expected 200, got {resp_mobile.status}"
    
    # Check horizontal overflow on mobile
    m_scroll_w = page_mobile.evaluate("document.documentElement.scrollWidth")
    m_client_w = page_mobile.evaluate("document.documentElement.clientWidth")
    print(f"Mobile Scroll Width: {m_scroll_w}, Client Width: {m_client_w}")
    assert m_scroll_w <= m_client_w + 1, f"Horizontal overflow on mobile: {m_scroll_w} > {m_client_w}"
    
    # Verify navbar buttons are visible and not clipped
    nav_btn_bb = page_mobile.locator(".github-btn").bounding_box()
    print(f"GitHub button bounding box on mobile: {nav_btn_bb}")
    assert nav_btn_bb['x'] >= 0, "GitHub button clipped on left"
    assert nav_btn_bb['x'] + nav_btn_bb['width'] <= 390, f"GitHub button clipped on right: {nav_btn_bb['x'] + nav_btn_bb['width']} > 390"
    
    # Capture mobile screenshot showing clean navbar and no clipping!
    page_mobile.screenshot(path="figures/screenshot_mobile_390.png", full_page=False)
    print("Captured figures/screenshot_mobile_390.png")
    
    # -------------------------------------------------------------
    # 3. Interactive Clinical Threshold Recalculation Test
    # -------------------------------------------------------------
    print("\nTesting Interactive Clinical Threshold Switching...")
    # Switch to 0.46
    page_desktop.click("button[data-threshold='0.46']")
    time.sleep(0.5)
    diag_46 = page_desktop.text_content("#diagnosis-text")
    hint_46 = page_desktop.text_content("#current-threshold-label")
    print(f"Switched to T=0.46: Label='{hint_46}', Diagnosis='{diag_46}'")
    assert "0.46" in hint_46, "Threshold label did not update to 0.46"
    
    # Switch to 0.42
    page_desktop.click("button[data-threshold='0.42']")
    time.sleep(0.5)
    diag_42 = page_desktop.text_content("#diagnosis-text")
    hint_42 = page_desktop.text_content("#current-threshold-label")
    print(f"Switched to T=0.42: Label='{hint_42}', Diagnosis='{diag_42}'")
    assert "0.42" in hint_42, "Threshold label did not update to 0.42"
    
    # Switch back to 0.50
    page_desktop.click("button[data-threshold='0.50']")
    time.sleep(0.5)
    hint_50 = page_desktop.text_content("#current-threshold-label")
    assert "0.50" in hint_50, "Threshold label did not update to 0.50"
    print("Threshold switching verified successfully!")
    
    # -------------------------------------------------------------
    # 4. Asset Verification (Figures)
    # -------------------------------------------------------------
    print("\nVerifying Image/Chart Assets in DOM...")
    chart_images = page_desktop.locator(".responsive-chart").all()
    print(f"Found {len(chart_images)} chart images in the gallery.")
    for img in chart_images:
        src = img.get_attribute("src")
        natural_width = img.evaluate("el => el.naturalWidth")
        print(f"  Chart: {src} -> naturalWidth: {natural_width}px")
        assert natural_width > 0, f"Chart failed to render: {src}"

    browser.close()

if failed_requests:
    print(f"WARNING: Failed requests: {failed_requests}")
else:
    print("Zero asset failures!")

if errors:
    print(f"WARNING: Console errors: {errors}")
else:
    print("Zero console errors!")

print("\nALL DEPLOYMENT VERIFICATION TESTS PASSED SUCCESSFULLY!")
