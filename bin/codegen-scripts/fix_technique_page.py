with open('frontend/src/pages/TechniquePage.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Fix left panel - add show/hide logic
content = content.replace(
    '      {/* \u2500\u2500\u2500 LEFT \u2014 Library \u2500\u2500\u2500 */}\n      <div className="flex-1 flex flex-col overflow-hidden border-r border-gray-800">',
    '      {/* \u2500\u2500\u2500 LEFT \u2014 Library \u2500\u2500\u2500 */}\n      <div className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 ${showRightPanel ? "hidden lg:flex" : "flex"}`}>',
    1
)

# Fix right panel
content = content.replace(
    '<div className="w-[440px] flex flex-col bg-gray-950 flex-shrink-0">',
    '<div className={`${showRightPanel ? "flex" : "hidden"} lg:flex w-full lg:w-[440px] flex-col bg-gray-950 lg:flex-shrink-0`}>',
    1
)

with open('frontend/src/pages/TechniquePage.jsx', 'w', encoding='utf-8') as f:
    f.write(content)

print('Done')
