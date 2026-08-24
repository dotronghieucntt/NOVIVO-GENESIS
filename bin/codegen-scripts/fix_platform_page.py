with open('frontend/src/pages/PlatformPage.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
    '<div className="flex-1 flex flex-col overflow-hidden border-r border-gray-800">',
    '<div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 ${showRightPanel ? "hidden lg:flex" : "flex"}`}>',
    1
)

content = content.replace(
    '<div className="w-[360px] flex-shrink-0 flex flex-col overflow-hidden">',
    '<div className={`${showRightPanel ? "flex" : "hidden"} lg:flex w-full lg:w-[360px] lg:flex-shrink-0 flex-col overflow-hidden`}>',
    1
)

with open('frontend/src/pages/PlatformPage.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print('Done')
