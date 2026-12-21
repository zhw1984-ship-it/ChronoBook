-- 时光手帐 ChronoBook 插件界面

ChronoBook = ChronoBook or {}
local CB = ChronoBook

local MANUAL_CATEGORIES = {
    [1] = { "其他收入", "打团工资", "补贴", "卖材料", "代打收入" },
    [2] = { "其他支出", "拍装备", "药水合剂", "附魔宝石", "修理", "交通传送", "团费", "罚款", "修理费" },
}

local function CreatePanelFrame(name, parent, width, height)
    local frame = CreateFrame(
        "Frame",
        name,
        parent,
        BackdropTemplateMixin and "BackdropTemplate" or nil
    )
    frame:SetSize(width, height)
    if frame.SetBackdrop then
        frame:SetBackdrop({
            bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background",
            edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
            tile = true,
            tileSize = 16,
            edgeSize = 14,
            insets = { left = 4, right = 4, top = 4, bottom = 4 },
        })
    end
    return frame
end

local function CreateButton(parent, text, width, height)
    local button = CreateFrame("Button", nil, parent, "UIPanelButtonTemplate")
    button:SetSize(width, height)
    button:SetText(text)
    return button
end

local function CreateRowText(parent, x, y, width)
    local fontString = parent:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    fontString:SetPoint("TOPLEFT", parent, "TOPLEFT", x, y)
    fontString:SetWidth(width)
    fontString:SetJustifyH("LEFT")
    fontString:SetText("")
    return fontString
end

local function TruncateUtf8(text, maxChars)
    if not text or text == "" then
        return ""
    end
    local count = 0
    for _ in text:gmatch("[%z\1-\127\194-\244][\128-\191]*") do
        count = count + 1
    end
    if count <= maxChars then
        return text
    end
    local result = {}
    local index = 0
    for char in text:gmatch("[%z\1-\127\194-\244][\128-\191]*") do
        index = index + 1
        if index > maxChars - 1 then
            break
        end
        result[#result + 1] = char
    end
    return table.concat(result) .. "…"
end

local function ParseGoldToCopper(text)
    local value = CB.Trim(text or "")
    value = value:gsub(",", ""):gsub("，", "")
    if value == "" then
        return nil
    end
    local goldPart, fracPart = value:match("^(%d+)%.?(%d*)$")
    if not goldPart then
        local onlyFrac = value:match("^%.(%d+)$")
        if onlyFrac then
            goldPart = "0"
            fracPart = onlyFrac
        else
            return nil
        end
    end
    if fracPart and #fracPart > 2 then
        return nil
    end
    local gold = tonumber(goldPart)
    if not gold then
        return nil
    end
    local copper = gold * 10000
    if fracPart and fracPart ~= "" then
        local normalized = (fracPart .. "00"):sub(1, 2)
        copper = copper + (tonumber(normalized) or 0) * 100
    end
    copper = math.floor(copper)
    if copper <= 0 or copper > 99999999999 then
        return nil
    end
    return copper
end

function CB:GetViewKey()
    if not CB.viewKey or not ChronoBookDB.characters[CB.viewKey] then
        CB.viewKey = CB.currentKey
    end
    if not CB.viewKey then
        local keys = CB:GetCharacterKeys()
        CB.viewKey = keys[1]
    end
    return CB.viewKey
end

function CB:SetStatus(text)
    if CB.ui and CB.ui.footerText then
        CB.ui.footerText:SetText("提示：" .. (text or "输入 /cb 或 /chronobook 可随时打开或关闭本窗口。"))
    end
end

function CB:EnsureMainFrame()
    if CB.ui and CB.ui.frame then
        return CB.ui
    end

    local frame = CreatePanelFrame("ChronoBookFrame", UIParent, 780, 540)
    frame:SetPoint("CENTER", UIParent, "CENTER", 0, 0)
    frame:SetMovable(true)
    frame:EnableMouse(true)
    frame:RegisterForDrag("LeftButton")
    frame:SetScript("OnDragStart", frame.StartMoving)
    frame:SetScript("OnDragStop", frame.StopMovingOrSizing)
    frame:SetClampedToScreen(true)
    frame:SetFrameStrata("DIALOG")

    local title = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
    title:SetPoint("TOPLEFT", frame, "TOPLEFT", 22, -16)
    title:SetText("时光手帐 · 插件版 v" .. CB.VERSION)
    title:SetTextColor(1, 0.82, 0.45)

    local closeButton = CreateFrame("Button", nil, frame, "UIPanelCloseButton")
    closeButton:SetPoint("TOPRIGHT", frame, "TOPRIGHT", -4, -4)
    closeButton:SetScript("OnClick", function()
        frame:Hide()
    end)

    local headerText = frame:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    headerText:SetPoint("TOPLEFT", frame, "TOPLEFT", 24, -48)
    headerText:SetWidth(732)
    headerText:SetJustifyH("LEFT")
    headerText:SetTextColor(0.95, 0.86, 0.65)

    local tabRecords = CreateButton(frame, "流水记录", 120, 26)
    tabRecords:SetPoint("TOPLEFT", frame, "TOPLEFT", 24, -78)
    local tabExport = CreateButton(frame, "导出加密", 120, 26)
    tabExport:SetPoint("TOPLEFT", frame, "TOPLEFT", 152, -78)

    local recordsPanel = CreateFrame("Frame", nil, frame)
    recordsPanel:SetPoint("TOPLEFT", frame, "TOPLEFT", 20, -112)
    recordsPanel:SetSize(740, 380)

    local CHAR_TAB_COUNT = 12
    local charTabs = {}
    for slot = 1, CHAR_TAB_COUNT do
        local row = math.floor((slot - 1) / 6)
        local col = (slot - 1) % 6
        local tab = CreateButton(recordsPanel, "", 114, 24)
        tab:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 8 + col * 118, -2 - row * 28)
        tab:Hide()
        tab:SetScript("OnClick", function(self)
            if self.pageDelta then
                CB.charPage = math.max(1, (CB.charPage or 1) + self.pageDelta)
                CB:RefreshMain()
            elseif self.charKey then
                CB.viewKey = self.charKey
                CB.page = 1
                CB:RefreshMain()
            end
        end)
        tab:SetScript("OnEnter", function(self)
            if self.charKey then
                GameTooltip:SetOwner(self, "ANCHOR_BOTTOM")
                GameTooltip:SetText(CB:GetCharacterDisplayName(self.charKey), 1, 0.82, 0.45)
                GameTooltip:Show()
            end
        end)
        tab:SetScript("OnLeave", function()
            GameTooltip:Hide()
        end)
        charTabs[slot] = tab
    end

    local columnHeaders = {
        { "时间", 12, 84 },
        { "类型", 100, 34 },
        { "分类", 138, 74 },
        { "金额", 216, 104 },
        { "物品", 324, 126 },
        { "备注", 454, 212 },
        { "操作", 674, 48 },
    }
    for _, column in ipairs(columnHeaders) do
        local label = recordsPanel:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
        label:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", column[2], -58)
        label:SetWidth(column[3])
        label:SetJustifyH("LEFT")
        label:SetText(column[1])
        label:SetTextColor(0.72, 0.63, 0.45)
    end

    local rows = {}
    for rowIndex = 1, CB.PAGE_SIZE do
        local y = -80 - (rowIndex - 1) * 30
        local widgets = {}
        widgets.time = CreateRowText(recordsPanel, 12, y, 84)
        widgets.type = CreateRowText(recordsPanel, 100, y, 34)
        widgets.category = CreateRowText(recordsPanel, 138, y, 74)
        widgets.amount = CreateRowText(recordsPanel, 216, y, 104)
        widgets.item = CreateRowText(recordsPanel, 324, y, 126)
        widgets.item:SetWordWrap(false)
        widgets.note = CreateRowText(recordsPanel, 454, y, 212)
        widgets.note:SetWordWrap(false)
        local deleteButton = CreateButton(recordsPanel, "删除", 46, 22)
        deleteButton:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 674, y + 2)
        local capturedRow = rowIndex
        deleteButton:SetScript("OnClick", function()
            local targetIndex = CB.ui and CB.ui.deleteTargets and CB.ui.deleteTargets[capturedRow]
            if not targetIndex then
                return
            end
            CB.pendingDelete = { key = CB:GetViewKey(), index = targetIndex }
            StaticPopup_Show("CHRONOBOOK_CONFIRM_DELETE")
        end)
        deleteButton:Hide()
        widgets.deleteButton = deleteButton
        rows[rowIndex] = widgets
    end

    local emptyText = recordsPanel:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    emptyText:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 10, -170)
    emptyText:SetWidth(720)
    emptyText:SetJustifyH("CENTER")
    emptyText:SetText("暂无本地流水。插件会自动记录金币变动，也可以点击右下角「记一笔」手动添加。")

    local prevButton = CreateButton(recordsPanel, "上一页", 70, 24)
    prevButton:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 8, -336)
    local pageText = recordsPanel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    pageText:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 86, -342)
    pageText:SetWidth(240)
    pageText:SetJustifyH("LEFT")
    local nextButton = CreateButton(recordsPanel, "下一页", 70, 24)
    nextButton:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 250, -336)
    local addButton = CreateButton(recordsPanel, "记一笔", 100, 24)
    addButton:SetPoint("TOPLEFT", recordsPanel, "TOPLEFT", 630, -336)

    local exportPanel = CreateFrame("Frame", nil, frame)
    exportPanel:SetPoint("TOPLEFT", frame, "TOPLEFT", 20, -112)
    exportPanel:SetSize(740, 380)
    exportPanel:Hide()

    local exportDesc = exportPanel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    exportDesc:SetPoint("TOPLEFT", exportPanel, "TOPLEFT", 8, -4)
    exportDesc:SetWidth(724)
    exportDesc:SetHeight(62)
    exportDesc:SetJustifyH("LEFT")
    exportDesc:SetText(
        "在游戏内记录的角色与流水保存在本机。选择导出范围后会生成加密导出数据：\n"
            .. "· 「导出当前角色」生成当前登录角色的数据\n"
            .. "· 「导出全部角色」生成本账号所有登录过的角色数据\n"
            .. "生成后退出游戏或输入 /reload 写入本地文件，再运行插件包内 ChronoBookSync 目录的桌面导出助手，会在桌面生成加密文件（.cbx）。\n"
            .. "随后在时光手帐在线版「插件同步」页面上传该文件即可更新数据，重复文件会自动跳过已导入的流水。"
    )

    local exportCurrentButton = CreateButton(exportPanel, "导出当前角色", 130, 26)
    exportCurrentButton:SetPoint("TOPLEFT", exportPanel, "TOPLEFT", 8, -76)
    local exportAllButton = CreateButton(exportPanel, "导出全部角色", 130, 26)
    exportAllButton:SetPoint("TOPLEFT", exportPanel, "TOPLEFT", 148, -76)

    local exportBox = CreateFrame(
        "EditBox",
        nil,
        exportPanel,
        BackdropTemplateMixin and "BackdropTemplate" or nil
    )
    exportBox:SetSize(724, 232)
    exportBox:SetPoint("TOPLEFT", exportPanel, "TOPLEFT", 8, -112)
    if exportBox.SetBackdrop then
        exportBox:SetBackdrop({
            bgFile = "Interface\\ChatFrame\\ChatFrameBackground",
            edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
            tile = true,
            tileSize = 16,
            edgeSize = 12,
            insets = { left = 8, right = 8, top = 8, bottom = 8 },
        })
    end
    exportBox:SetMultiLine(true)
    exportBox:SetAutoFocus(false)
    exportBox:SetFontObject("ChatFontNormal")
    exportBox:SetTextInsets(10, 10, 10, 10)
    exportBox:EnableMouse(true)
    exportBox:SetTextColor(0.95, 0.9, 0.78)
    exportBox:SetScript("OnEscapePressed", function(self)
        self:ClearFocus()
    end)
    exportBox:SetScript("OnMouseDown", function(self)
        self:SetFocus()
    end)

    local exportStatus = exportPanel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    exportStatus:SetPoint("TOPLEFT", exportPanel, "TOPLEFT", 8, -354)
    exportStatus:SetWidth(724)
    exportStatus:SetHeight(24)
    exportStatus:SetJustifyH("LEFT")
    exportStatus:SetTextColor(0.82, 0.75, 0.55)
    exportStatus:SetText("")

    local footerText = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
    footerText:SetPoint("TOPLEFT", frame, "TOPLEFT", 24, -504)
    footerText:SetWidth(732)
    footerText:SetJustifyH("LEFT")
    footerText:SetTextColor(0.75, 0.7, 0.6)
    footerText:SetText("提示：输入 /cb 或 /chronobook 可随时打开或关闭本窗口。")

    local ui = {
        frame = frame,
        headerText = headerText,
        tabRecords = tabRecords,
        tabExport = tabExport,
        recordsPanel = recordsPanel,
        exportPanel = exportPanel,
        charTabs = charTabs,
        rows = rows,
        deleteTargets = {},
        emptyText = emptyText,
        prevButton = prevButton,
        nextButton = nextButton,
        pageText = pageText,
        addButton = addButton,
        exportDesc = exportDesc,
        exportCurrentButton = exportCurrentButton,
        exportAllButton = exportAllButton,
        exportBox = exportBox,
        exportStatus = exportStatus,
        footerText = footerText,
    }
    CB.ui = ui

    tabRecords:SetScript("OnClick", function()
        CB:ShowTab("records")
    end)
    tabExport:SetScript("OnClick", function()
        CB:ShowTab("export")
    end)
    prevButton:SetScript("OnClick", function()
        if CB.page and CB.page > 1 then
            CB.page = CB.page - 1
            CB:RefreshRecords()
        end
    end)
    nextButton:SetScript("OnClick", function()
        local key = CB:GetViewKey()
        local char = key and ChronoBookDB.characters[key]
        local total = (char and char.records and #char.records) or 0
        local totalPages = math.max(1, math.ceil(total / CB.PAGE_SIZE))
        if (CB.page or 1) < totalPages then
            CB.page = (CB.page or 1) + 1
            CB:RefreshRecords()
        end
    end)
    addButton:SetScript("OnClick", function()
        CB:OpenAddDialog()
    end)
    exportCurrentButton:SetScript("OnClick", function()
        CB:ExportCurrentCharacter()
    end)
    exportAllButton:SetScript("OnClick", function()
        CB:ExportAllCharacters()
    end)
    frame:SetScript("OnShow", function()
        if CB.ready then
            CB:UpdateCharacterInfo()
        end
        CB:ApplyTabVisibility()
        CB:RefreshMain()
        if CB.activeTab == "export" then
            CB:ExportCurrentCharacter()
        end
    end)

    return ui
end

function CB:ApplyTabVisibility()
    local ui = CB.ui
    if not ui then
        return
    end
    local tab = CB.activeTab or "records"
    if tab ~= "export" then
        tab = "records"
        CB.activeTab = "records"
    end
    ui.recordsPanel:Hide()
    ui.exportPanel:Hide()
    if tab == "export" then
        ui.exportPanel:Show()
        ui.tabRecords:SetText("流水记录")
        ui.tabExport:SetText("▶ 导出加密")
    else
        ui.recordsPanel:Show()
        ui.tabRecords:SetText("▶ 流水记录")
        ui.tabExport:SetText("导出加密")
    end
end

function CB:ShowTab(tab)
    CB.activeTab = tab
    CB:ApplyTabVisibility()
    if tab == "export" then
        CB:ExportCurrentCharacter()
    else
        CB:RefreshMain()
    end
end

function CB:RefreshMain()
    if not CB.ui then
        return
    end
    CB:RefreshHeader()
    CB:RefreshRecords()
end

function CB:RefreshHeader()
    local ui = CB.ui
    if not ui then
        return
    end
    local key = CB:GetViewKey()
    local char = key and ChronoBookDB.characters[key]
    local info = (char and char.info) or {}
    local count = (char and char.records and #char.records) or 0
    local level = tonumber(info.level) or 0
    if key == CB.currentKey then
        local money = GetMoney and GetMoney() or 0
        ui.headerText:SetText(
            string.format(
                "当前角色：%s · %s · %s · %s · %d 级    金币：%s    本地流水：%d 条",
                info.name or "?",
                info.realm or "?",
                info.class or "?",
                info.faction or "?",
                level,
                CB.FormatMoney(money),
                count
            )
        )
    else
        ui.headerText:SetText(
            string.format(
                "查看角色：%s · %s · %s · %s · %d 级    本地流水：%d 条（可在下方切换角色）",
                info.name or "?",
                info.realm or "?",
                info.class or "?",
                info.faction or "?",
                level,
                count
            )
        )
    end
end

function CB:RefreshRecords()
    local ui = CB.ui
    if not ui then
        return
    end
    local key = CB:GetViewKey()
    local char = key and ChronoBookDB.characters[key]
    local records = (char and char.records) or {}
    local total = #records
    local pageSize = CB.PAGE_SIZE
    local totalPages = math.max(1, math.ceil(total / pageSize))
    CB.page = CB.page or 1
    if CB.page > totalPages then
        CB.page = totalPages
    end
    if CB.page < 1 then
        CB.page = 1
    end

    CB:RefreshCharacterTabs(key)
    if total == 0 then
        ui.emptyText:Show()
    else
        ui.emptyText:Hide()
    end
    ui.pageText:SetText(string.format("第 %d / %d 页，共 %d 条", CB.page, totalPages, total))
    ui.prevButton:SetEnabled(CB.page > 1)
    ui.nextButton:SetEnabled(CB.page < totalPages)
    ui.deleteTargets = {}

    for rowIndex = 1, pageSize do
        local widgets = ui.rows[rowIndex]
        local recordIndex = total - ((CB.page - 1) * pageSize + (rowIndex - 1))
        local record = records[recordIndex]
        if record then
            widgets.time:SetText(CB.FormatLocalTime(record.ts))
            if record.type == 2 then
                widgets.type:SetText("支出")
                widgets.type:SetTextColor(1, 0.48, 0.48)
            else
                widgets.type:SetText("收入")
                widgets.type:SetTextColor(0.5, 0.9, 0.58)
            end
            widgets.category:SetText(TruncateUtf8(record.category or "", 7))
            if record.type == 2 then
                widgets.amount:SetText("-" .. CB.FormatMoney(record.amountCopper))
            else
                widgets.amount:SetText("+" .. CB.FormatMoney(record.amountCopper))
            end
            widgets.item:SetText(TruncateUtf8(record.item or "", 10))
            local note = record.note or ""
            if record.raidInstance and record.raidInstance ~= "" then
                note = "[" .. record.raidInstance .. "] " .. note
            end
            widgets.note:SetText(TruncateUtf8(note, 16))
            widgets.deleteButton:Show()
            ui.deleteTargets[rowIndex] = recordIndex
        else
            widgets.time:SetText("")
            widgets.type:SetText("")
            widgets.category:SetText("")
            widgets.amount:SetText("")
            widgets.item:SetText("")
            widgets.note:SetText("")
            widgets.deleteButton:Hide()
        end
    end
end

function CB:RefreshCharacterTabs(selectedKey)
    local ui = CB.ui
    if not ui or not ui.charTabs then
        return
    end
    local keys = CB:GetCharacterKeys()
    local total = #keys
    local tabs = ui.charTabs
    local slotCount = #tabs
    local pageSize = total > slotCount and (slotCount - 2) or slotCount
    local totalPages = math.max(1, math.ceil(total / pageSize))
    CB.charPage = math.max(1, math.min(CB.charPage or 1, totalPages))
    local pageStart = (CB.charPage - 1) * pageSize

    for slot = 1, slotCount do
        local tab = tabs[slot]
        tab:Hide()
        tab.charKey = nil
        tab.pageDelta = nil
        tab:Enable()
    end

    if total == 0 then
        local tab = tabs[1]
        tab:Show()
        tab:SetText("角色：暂无")
        tab:Disable()
        return
    end

    local usePager = total > pageSize
    local visibleChars = usePager and pageSize or total
    local tabIndex = 0
    for index = 1, visibleChars do
        local key = keys[pageStart + index]
        if not key then
            break
        end
        tabIndex = tabIndex + 1
        local tab = tabs[tabIndex]
        local info = (ChronoBookDB.characters[key] and ChronoBookDB.characters[key].info) or {}
        local label = TruncateUtf8(info.name or key, 5)
        if key == CB.currentKey then
            label = "★" .. label
        end
        tab.charKey = key
        tab:Show()
        tab:Enable()
        tab:SetText(label)
        local fontString = tab.GetFontString and tab:GetFontString()
        if fontString then
            if key == selectedKey then
                fontString:SetTextColor(1, 0.82, 0.45)
            elseif key == CB.currentKey then
                fontString:SetTextColor(0.55, 0.9, 0.6)
            else
                fontString:SetTextColor(1, 0.92, 0.72)
            end
        end
    end

    if usePager then
        local slots = { slotCount - 1, slotCount }
        local deltas = { -1, 1 }
        local labels = { "◀ 上一页", "下一页 ▶" }
        for i = 1, 2 do
            local tab = tabs[slots[i]]
            tab:Show()
            tab:SetText(labels[i])
            tab.pageDelta = deltas[i]
            if (i == 1 and CB.charPage <= 1) or (i == 2 and CB.charPage >= totalPages) then
                tab:Disable()
            else
                tab:Enable()
            end
            local fontString = tab.GetFontString and tab:GetFontString()
            if fontString then
                fontString:SetTextColor(1, 0.92, 0.72)
            end
        end
    end
end

function CB:ExportCurrentCharacter()
    local key = CB.currentKey or CB:GetViewKey()
    local char = key and ChronoBookDB.characters[key]
    if not char then
        if CB.ui and CB.ui.exportBox then
            CB.ui.exportBox:SetText("")
            CB.ui.exportStatus:SetText("当前没有可导出的角色数据，请先登录角色。")
        end
        return
    end
    local json = CB:BuildCharacterExport(key) or ""
    local encrypted = CB:EncryptExport(json)
    CB:SaveExportPayload(encrypted, "current")
    local count = (char.records and #char.records) or 0
    if CB.ui and CB.ui.exportBox then
        CB.ui.exportBox:SetText(encrypted)
        CB.ui.exportStatus:SetText(
            string.format(
                "已生成角色 %s 的加密导出数据，共 %d 条流水。请退出游戏或输入 /reload 后运行桌面导出助手，将在桌面生成加密文件。",
                CB:GetCharacterDisplayName(key),
                count
            )
        )
    end
    CB:SetStatus("已生成加密导出数据，请退出游戏或输入 /reload 后运行桌面导出助手。")
end

function CB:ExportAllCharacters()
    local keys = CB:GetCharacterKeys()
    if #keys == 0 then
        if CB.ui and CB.ui.exportBox then
            CB.ui.exportBox:SetText("")
            CB.ui.exportStatus:SetText("当前没有可导出的角色数据。")
        end
        return
    end
    local json = CB:BuildAllCharactersExport() or ""
    local encrypted = CB:EncryptExport(json)
    CB:SaveExportPayload(encrypted, "all")
    local totalRecords = 0
    for _, key in ipairs(keys) do
        local char = ChronoBookDB.characters[key]
        totalRecords = totalRecords + ((char and char.records and #char.records) or 0)
    end
    if CB.ui and CB.ui.exportBox then
        CB.ui.exportBox:SetText(encrypted)
        CB.ui.exportStatus:SetText(
            string.format(
                "已生成全部 %d 个角色的加密导出数据，共 %d 条流水。请退出游戏或输入 /reload 后运行桌面导出助手，将在桌面生成加密文件。",
                #keys,
                totalRecords
            )
        )
    end
    CB:SetStatus("已生成加密导出数据，请退出游戏或输入 /reload 后运行桌面导出助手。")
end

function CB:EnsureAddFrame()
    if CB.addFrame then
        return CB.addFrame, CB.addWidgets
    end
    local frame = CreatePanelFrame("ChronoBookAddFrame", UIParent, 420, 360)
    frame:SetPoint("CENTER", UIParent, "CENTER", 0, 0)
    frame:SetMovable(true)
    frame:EnableMouse(true)
    frame:RegisterForDrag("LeftButton")
    frame:SetScript("OnDragStart", frame.StartMoving)
    frame:SetScript("OnDragStop", frame.StopMovingOrSizing)
    frame:SetClampedToScreen(true)
    frame:SetFrameStrata("DIALOG")

    local title = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
    title:SetPoint("TOPLEFT", frame, "TOPLEFT", 18, -16)
    title:SetText("记一笔（本地）")
    title:SetTextColor(1, 0.82, 0.45)
    local closeButton = CreateFrame("Button", nil, frame, "UIPanelCloseButton")
    closeButton:SetPoint("TOPRIGHT", frame, "TOPRIGHT", -4, -4)
    closeButton:SetScript("OnClick", function()
        frame:Hide()
    end)

    local targetText = frame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    targetText:SetPoint("TOPLEFT", frame, "TOPLEFT", 20, -46)
    targetText:SetWidth(380)
    targetText:SetJustifyH("LEFT")
    targetText:SetTextColor(0.85, 0.8, 0.65)

    local function CreateFieldLabel(text, y)
        local label = frame:CreateFontString(nil, "OVERLAY", "GameFontNormal")
        label:SetPoint("TOPLEFT", frame, "TOPLEFT", 20, y)
        label:SetWidth(90)
        label:SetJustifyH("LEFT")
        label:SetText(text)
        return label
    end

    CreateFieldLabel("类型", -78)
    local typeButton = CreateButton(frame, "收入", 100, 26)
    typeButton:SetPoint("TOPLEFT", frame, "TOPLEFT", 110, -74)

    CreateFieldLabel("分类", -114)
    local categoryButton = CreateButton(frame, "其他收入", 180, 26)
    categoryButton:SetPoint("TOPLEFT", frame, "TOPLEFT", 110, -110)

    CreateFieldLabel("金额（金）", -150)
    local amountBox = CreateFrame("EditBox", nil, frame, "InputBoxTemplate")
    amountBox:SetSize(200, 22)
    amountBox:SetPoint("TOPLEFT", frame, "TOPLEFT", 118, -146)
    amountBox:SetAutoFocus(false)
    amountBox:SetMaxLetters(16)
    local amountHint = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
    amountHint:SetPoint("TOPLEFT", frame, "TOPLEFT", 118, -170)
    amountHint:SetWidth(280)
    amountHint:SetJustifyH("LEFT")
    amountHint:SetTextColor(0.65, 0.62, 0.55)
    amountHint:SetText("支持小数：123.45 表示 123 金 45 银")

    CreateFieldLabel("备注", -198)
    local noteBox = CreateFrame("EditBox", nil, frame, "InputBoxTemplate")
    noteBox:SetSize(270, 22)
    noteBox:SetPoint("TOPLEFT", frame, "TOPLEFT", 110, -194)
    noteBox:SetAutoFocus(false)
    noteBox:SetMaxLetters(100)

    CreateFieldLabel("副本（选填）", -234)
    local raidBox = CreateFrame("EditBox", nil, frame, "InputBoxTemplate")
    raidBox:SetSize(230, 22)
    raidBox:SetPoint("TOPLEFT", frame, "TOPLEFT", 118, -230)
    raidBox:SetAutoFocus(false)
    raidBox:SetMaxLetters(64)
    local raidHint = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
    raidHint:SetPoint("TOPLEFT", frame, "TOPLEFT", 118, -254)
    raidHint:SetWidth(280)
    raidHint:SetJustifyH("LEFT")
    raidHint:SetTextColor(0.65, 0.62, 0.55)
    raidHint:SetText("需与在线版副本名一致，例如：熔火之心")

    local errorText = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
    errorText:SetPoint("TOPLEFT", frame, "TOPLEFT", 20, -282)
    errorText:SetWidth(380)
    errorText:SetJustifyH("LEFT")
    errorText:SetTextColor(1, 0.4, 0.4)
    errorText:SetText("")

    local cancelButton = CreateButton(frame, "取消", 80, 26)
    cancelButton:SetPoint("TOPLEFT", frame, "TOPLEFT", 240, -318)
    local saveButton = CreateButton(frame, "保存", 80, 26)
    saveButton:SetPoint("TOPLEFT", frame, "TOPLEFT", 326, -318)

    local widgets = {
        frame = frame,
        targetText = targetText,
        typeButton = typeButton,
        categoryButton = categoryButton,
        amountBox = amountBox,
        noteBox = noteBox,
        raidBox = raidBox,
        errorText = errorText,
        cancelButton = cancelButton,
        saveButton = saveButton,
    }
    CB.addFrame = frame
    CB.addWidgets = widgets

    typeButton:SetScript("OnClick", function()
        local state = CB.addState
        if not state then
            return
        end
        state.txType = state.txType == 1 and 2 or 1
        state.categoryIndex = 1
        CB:RefreshAddForm()
    end)
    categoryButton:SetScript("OnClick", function()
        local state = CB.addState
        if not state then
            return
        end
        local list = MANUAL_CATEGORIES[state.txType]
        state.categoryIndex = (state.categoryIndex % #list) + 1
        CB:RefreshAddForm()
    end)
    cancelButton:SetScript("OnClick", function()
        frame:Hide()
    end)
    saveButton:SetScript("OnClick", function()
        CB:SaveManualRecord()
    end)

    return frame, widgets
end

function CB:RefreshAddForm()
    local widgets = CB.addWidgets
    local state = CB.addState
    if not widgets or not state then
        return
    end
    widgets.typeButton:SetText(state.txType == 1 and "收入" or "支出")
    local list = MANUAL_CATEGORIES[state.txType]
    if state.categoryIndex > #list then
        state.categoryIndex = 1
    end
    widgets.categoryButton:SetText(list[state.categoryIndex] or list[1])
    widgets.targetText:SetText("记录到角色：" .. CB:GetCharacterDisplayName(state.targetKey or CB:GetViewKey()))
end

function CB:OpenAddDialog()
    local key = CB:GetViewKey()
    if not key or not ChronoBookDB.characters[key] then
        CB:SetStatus("当前没有可用的角色，请先登录角色。")
        return
    end
    local frame, widgets = CB:EnsureAddFrame()
    CB.addState = { txType = 1, categoryIndex = 1, targetKey = key }
    widgets.amountBox:SetText("")
    widgets.noteBox:SetText("")
    widgets.raidBox:SetText("")
    widgets.errorText:SetText("")
    CB:RefreshAddForm()
    frame:Show()
    widgets.amountBox:SetFocus()
end

function CB:SaveManualRecord()
    local widgets = CB.addWidgets
    local state = CB.addState
    if not widgets or not state then
        return
    end
    local copper = ParseGoldToCopper(widgets.amountBox:GetText())
    if not copper then
        widgets.errorText:SetText("请输入正确的金额（金），例如 123 或 123.45")
        return
    end
    local key = state.targetKey or CB:GetViewKey()
    local list = MANUAL_CATEGORIES[state.txType]
    local category = list[state.categoryIndex] or list[1]
    local note = CB.Trim(widgets.noteBox:GetText())
    if note == "" then
        note = "插件手动记录"
    end
    local raid = CB.Trim(widgets.raidBox:GetText())
    local record = CB:AddRecord(key, {
        type = state.txType,
        category = category,
        amountCopper = copper,
        ts = time(),
        note = note,
        raidInstance = raid ~= "" and raid or nil,
        sourceType = "manual",
    })
    if record then
        if CB.addFrame then
            CB.addFrame:Hide()
        end
        CB:SetStatus(
            "已添加 1 条本地记录："
                .. (state.txType == 1 and "收入 " or "支出 ")
                .. CB.FormatMoney(copper)
        )
    else
        widgets.errorText:SetText("保存失败，请确认角色数据存在")
    end
end

function CB:OnDataChanged()
    if CB.ui and CB.ui.frame and CB.ui.frame:IsShown() then
        CB:RefreshMain()
    end
end

function CB:OnSessionReady()
    if CB.ui and CB.ui.frame and CB.ui.frame:IsShown() then
        CB:RefreshMain()
    end
end

function CB:OpenWindow()
    CB:InitDB()
    if not CB.activeTab then
        CB.activeTab = "records"
    end
    local ui = CB:EnsureMainFrame()
    if CB.ready then
        CB:UpdateCharacterInfo()
    end
    ui.frame:Show()
end

function CB:ToggleWindow()
    if CB.ui and CB.ui.frame and CB.ui.frame:IsShown() then
        CB.ui.frame:Hide()
    else
        CB:OpenWindow()
    end
end

StaticPopupDialogs["CHRONOBOOK_CONFIRM_DELETE"] = {
    text = "确定删除这条本地流水记录吗？删除后不可恢复（已同步到在线版的记录不受影响）。",
    button1 = YES,
    button2 = NO,
    OnAccept = function()
        local target = CB.pendingDelete
        CB.pendingDelete = nil
        if target and CB:DeleteRecordAt(target.key, target.index) then
            CB:SetStatus("已删除 1 条本地记录。")
        end
    end,
    OnCancel = function()
        CB.pendingDelete = nil
    end,
    timeout = 0,
    whileDead = true,
    hideOnEscape = true,
    preferredIndex = 3,
}

SLASH_CHRONOBOOK1 = "/cb"
SLASH_CHRONOBOOK2 = "/chronobook"
SlashCmdList["CHRONOBOOK"] = function(msg)
    local command = CB.Trim(msg or ""):lower()
    if command == "export" then
        CB.activeTab = "export"
        CB:OpenWindow()
    else
        CB:ToggleWindow()
    end
end
