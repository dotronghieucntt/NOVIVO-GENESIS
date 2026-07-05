fp = 'frontend/src/pages/FailureLibraryPage.jsx'
with open(fp, 'r', encoding='utf-8') as f:
    content = f.read()

# Fix left panel div - make it hide when right panel is shown on mobile
old1 = 'className="flex-1 flex flex-col overflow-hidden border-r border-gray-800 min-w-0">'
new1 = 'className={`flex-1 flex flex-col overflow-hidden border-r border-gray-800 min-w-0 ${showRightPanel ? \'hidden lg:flex\' : \'flex\'}`}>'
content = content.replace(old1, new1, 1)

# Fix right panel div - hide on mobile by default, show on toggle
old2 = 'className="w-[380px] flex-shrink-0 flex flex-col overflow-hidden">'
new2 = 'className={`${showRightPanel ? \'flex\' : \'hidden\'} lg:flex w-full lg:w-[380px] lg:flex-shrink-0 flex-col overflow-hidden`}>'
content = content.replace(old2, new2, 1)

with open(fp, 'w', encoding='utf-8') as f:
    f.write(content)
print('Done - Replaced', old1[:50], 'and', old2[:50])
