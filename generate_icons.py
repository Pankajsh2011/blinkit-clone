import os
from PIL import Image

apps = [
    (r'F:/blinkit-clone/frontend/customer-app', r'F:/blinkit-clone/frontend/customer-app/public/logo.png', '#016914', (1, 105, 20)),
    (r'F:/blinkit-clone/frontend/delivery-app', r'F:/blinkit-clone/frontend/delivery-app/public/logo.png', '#EA580C', (234, 88, 12)),
    (r'F:/blinkit-clone/frontend/admin-dashboard', r'F:/blinkit-clone/frontend/admin-dashboard/public/logo.png', '#1D4ED8', (29, 78, 216))
]

foreground_sizes = {
    'mipmap-mdpi': 108,
    'mipmap-hdpi': 162,
    'mipmap-xhdpi': 216,
    'mipmap-xxhdpi': 324,
    'mipmap-xxxhdpi': 432
}

legacy_sizes = {
    'mipmap-mdpi': 48,
    'mipmap-hdpi': 72,
    'mipmap-xhdpi': 96,
    'mipmap-xxhdpi': 144,
    'mipmap-xxxhdpi': 192
}

for app_base, src_logo_path, bg_hex, bg_rgb in apps:
    if not os.path.exists(src_logo_path):
        print(f'Logo not found: {src_logo_path}')
        continue

    im_logo = Image.open(src_logo_path).convert('RGBA')
    res_dir = os.path.join(app_base, 'android', 'app', 'src', 'main', 'res')
    if os.path.exists(res_dir):
        # 1. Generate adaptive foreground (ic_launcher_foreground.png)
        for folder, canvas_size in foreground_sizes.items():
            out_folder = os.path.join(res_dir, folder)
            os.makedirs(out_folder, exist_ok=True)

            fg_canvas = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
            logo_size = int(canvas_size * 0.62)
            resized_logo = im_logo.resize((logo_size, logo_size), Image.Resampling.LANCZOS)
            offset = (canvas_size - logo_size) // 2
            fg_canvas.paste(resized_logo, (offset, offset), resized_logo)

            fg_path = os.path.join(out_folder, 'ic_launcher_foreground.png')
            fg_canvas.save(fg_path, 'PNG')

        # 2. Generate legacy launcher & round icons (ic_launcher.png & ic_launcher_round.png)
        for folder, size in legacy_sizes.items():
            out_folder = os.path.join(res_dir, folder)
            resized_icon = im_logo.resize((size, size), Image.Resampling.LANCZOS)
            resized_icon.save(os.path.join(out_folder, 'ic_launcher.png'), 'PNG')
            resized_icon.save(os.path.join(out_folder, 'ic_launcher_round.png'), 'PNG')

        # 3. Set ic_launcher_background.xml to each app's signature color
        values_dir = os.path.join(res_dir, 'values')
        os.makedirs(values_dir, exist_ok=True)
        bg_xml = os.path.join(values_dir, 'ic_launcher_background.xml')
        with open(bg_xml, 'w', encoding='utf-8') as f:
            f.write(f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{bg_hex}</color>\n</resources>\n')

        # 4. Generate Android splash screen logos
        splash_dirs = [d for d in os.listdir(res_dir) if d.startswith('drawable')]
        for s_dir in splash_dirs:
            full_s_dir = os.path.join(res_dir, s_dir)
            splash_file = os.path.join(full_s_dir, 'splash.png')
            if os.path.exists(splash_file):
                try:
                    old_im = Image.open(splash_file)
                    w, h = old_im.size
                    splash_canvas = Image.new('RGBA', (w, h), (255, 255, 255, 255))
                    s_logo_size = int(min(w, h) * 0.45)
                    if s_logo_size > 0:
                        r_logo = im_logo.resize((s_logo_size, s_logo_size), Image.Resampling.LANCZOS)
                        splash_canvas.paste(r_logo, ((w - s_logo_size) // 2, (h - s_logo_size) // 2), r_logo)
                        splash_canvas.save(splash_file, 'PNG')
                except Exception as e:
                    print(f'Error updating {splash_file}: {e}')

    # 5. Generate iOS AppIcon (1024x1024 RGB, NO alpha) & Splash
    ios_assets = os.path.join(app_base, 'ios', 'App', 'App', 'Assets.xcassets')
    if os.path.exists(ios_assets):
        appicon_path = os.path.join(ios_assets, 'AppIcon.appiconset', 'AppIcon-512@2x.png')
        if os.path.exists(os.path.dirname(appicon_path)):
            ios_icon = Image.new('RGBA', (1024, 1024), bg_rgb + (255,))
            icon_inner = int(1024 * 0.86)
            r_ios = im_logo.resize((icon_inner, icon_inner), Image.Resampling.LANCZOS)
            off = (1024 - icon_inner) // 2
            ios_icon.paste(r_ios, (off, off), r_ios)
            ios_icon.convert('RGB').save(appicon_path, 'PNG')

        splash_set = os.path.join(ios_assets, 'Splash.imageset')
        if os.path.exists(splash_set):
            for fname in os.listdir(splash_set):
                if fname.endswith('.png'):
                    sp_path = os.path.join(splash_set, fname)
                    sp_canvas = Image.new('RGBA', (2732, 2732), (255, 255, 255, 255))
                    sp_size = 900
                    r_sp = im_logo.resize((sp_size, sp_size), Image.Resampling.LANCZOS)
                    sp_off = (2732 - sp_size) // 2
                    sp_canvas.paste(r_sp, (sp_off, sp_off), r_sp)
                    sp_canvas.convert('RGB').save(sp_path, 'PNG')

    print(f'Done updating Android & iOS icons for {os.path.basename(app_base)} ({bg_hex})!')

print('ALL ANDROID & IOS ICONS UPDATED SUCCESSFULLY!')
