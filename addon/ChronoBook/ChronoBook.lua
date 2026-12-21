-- 时光手帐 ChronoBook 插件核心
-- 职责：读取当前角色信息、监听金币变动并归类为收支流水、保存到本地 SavedVariables、导出同步 JSON

ChronoBook = ChronoBook or {}
local CB = ChronoBook

CB.VERSION = "1.2.0"
CB.PAGE_SIZE = 8

local CLASS_TOKEN_NAMES = {
    WARRIOR = "战士",
    PALADIN = "圣骑士",
    HUNTER = "猎人",
    ROGUE = "潜行者",
    PRIEST = "牧师",
    DEATHKNIGHT = "死亡骑士",
    SHAMAN = "萨满祭司",
    MAGE = "法师",
    WARLOCK = "术士",
    DRUID = "德鲁伊",
    MONK = "武僧",
    DEMONHUNTER = "恶魔猎手",
    EVOKER = "唤魔师",
}

local CONTEXT_INFO = {
    trade = {
        [1] = { "其他收入", "玩家交易收入" },
        [2] = { "其他支出", "玩家交易支出" },
    },
    mail = {
        [1] = { "其他收入", "邮件金币收入" },
        [2] = { "其他支出", "邮件金币支出" },
    },
    merchant = {
        [1] = { "卖材料", "出售物品" },
        [2] = { "其他支出", "商人购买或修理" },
    },
    auction = {
        [1] = { "其他收入", "拍卖行收入" },
        [2] = { "其他支出", "拍卖行支出" },
    },
    loot = {
        [1] = { "其他收入", "拾取或出售金币" },
        [2] = { "其他支出", "金币变动" },
    },
    taxi = {
        [2] = { "交通传送", "飞行点交通" },
    },
    trainer = {
        [2] = { "其他支出", "学习技能" },
    },
    quest = {
        [1] = { "其他收入", "任务奖励" },
    },
}

local EVENTS = {
    "ADDON_LOADED",
    "PLAYER_LOGIN",
    "PLAYER_ENTERING_WORLD",
    "PLAYER_LEVEL_UP",
    "PLAYER_LOGOUT",
    "PLAYER_MONEY",
    "TRADE_SHOW",
    "TRADE_CLOSED",
    "TRADE_PLAYER_ITEM_CHANGED",
    "TRADE_TARGET_ITEM_CHANGED",
    "TRADE_ADDED",
    "MAIL_SHOW",
    "MAIL_CLOSED",
    "MAIL_SEND_SUCCESS",
    "MERCHANT_SHOW",
    "MERCHANT_CLOSED",
    "TAXIMAP_OPENED",
    "TAXIMAP_CLOSED",
    "TRAINER_SHOW",
    "TRAINER_CLOSED",
    "AUCTION_HOUSE_SHOW",
    "AUCTION_HOUSE_CLOSED",
    "AUCTION_ITEM_LIST_UPDATE",
    "AUCTION_BIDDER_LIST_UPDATE",
    "AUCTION_OWNED_LIST_UPDATE",
    "QUEST_TURNED_IN",
    "CHAT_MSG_MONEY",
}

local function Trim(value)
    if type(value) ~= "string" then
        return ""
    end
    return (value:gsub("^%s+", ""):gsub("%s+$", ""))
end

function CB.Trim(value)
    return Trim(value)
end

function CB.InitDB()
    if type(ChronoBookDB) ~= "table" then
        ChronoBookDB = {}
    end
    if type(ChronoBookDB.characters) ~= "table" then
        ChronoBookDB.characters = {}
    end
    -- 清理旧版云同步遗留的账号密码与明文同步数据
    ChronoBookDB.syncUsername = nil
    ChronoBookDB.syncPassword = nil
    ChronoBookDB.syncPayload = nil
    ChronoBookDB.version = 1
    CB.db = ChronoBookDB
    CB.ready = CB.ready or false
    CB.context = CB.context or nil
    CB.page = CB.page or 1
end

function CB.HashString(text)
    local hash = 5381
    local length = #text
    for index = 1, length do
        hash = (hash * 33 + text:byte(index)) % 4294967296
    end
    local high = math.floor(hash / 65536)
    local low = hash % 65536
    return string.format("%04x%04x", high, low)
end

function CB.FormatMoney(copper)
    copper = math.floor(tonumber(copper) or 0)
    if copper < 0 then
        copper = -copper
    end
    local gold = math.floor(copper / 10000)
    local silver = math.floor((copper % 10000) / 100)
    local rest = copper % 100
    if gold > 0 then
        return string.format("%d金 %d银 %d铜", gold, silver, rest)
    elseif silver > 0 then
        return string.format("%d银 %d铜", silver, rest)
    end
    return string.format("%d铜", rest)
end

function CB.FormatLocalTime(ts)
    return date("%m-%d %H:%M", tonumber(ts) or 0)
end

-- 将 Unix 时间戳格式化为 UTC ISO 8601（不依赖客户端 date 对时区的支持）
function CB.FormatUtcIso(ts)
    ts = math.floor(tonumber(ts) or 0)
    local days = math.floor(ts / 86400)
    local rem = ts - days * 86400
    local hour = math.floor(rem / 3600)
    rem = rem - hour * 3600
    local minute = math.floor(rem / 60)
    local second = rem - minute * 60

    local z = days + 719468
    local era = math.floor(z / 146097)
    local doe = z - era * 146097
    local yoe = math.floor(
        (doe - math.floor(doe / 1460) + math.floor(doe / 36524) - math.floor(doe / 146096)) / 365
    )
    local year = yoe + era * 400
    local doy = doe - (365 * yoe + math.floor(yoe / 4) - math.floor(yoe / 100))
    local mp = math.floor((5 * doy + 2) / 153)
    local day = doy - math.floor((153 * mp + 2) / 5) + 1
    local month = mp + (mp < 10 and 3 or -9)
    if month <= 2 then
        year = year + 1
    end
    return string.format(
        "%04d-%02d-%02dT%02d:%02d:%02dZ",
        year,
        month,
        day,
        hour,
        minute,
        second
    )
end

function CB.JsonString(value)
    local text = tostring(value or "")
    text = text:gsub("\\", "\\\\")
    text = text:gsub('"', '\\"')
    text = text:gsub("\r", "\\r")
    text = text:gsub("\n", "\\n")
    text = text:gsub("\t", "\\t")
    text = text:gsub("[%z\1-\31]", function(char)
        return string.format("\\u%04x", char:byte())
    end)
    return '"' .. text .. '"'
end

function CB:UpdateCharacterInfo()
    local name = UnitName("player")
    if not name then
        return nil
    end
    local realm = Trim(GetRealmName() or "")
    local key = name .. "@" .. realm
    local char = ChronoBookDB.characters[key]
    if not char then
        char = { info = {}, records = {}, nextSeq = 0, uid = CB.HashString(key) }
        ChronoBookDB.characters[key] = char
    end
    if type(char.records) ~= "table" then
        char.records = {}
    end
    if type(char.info) ~= "table" then
        char.info = {}
    end
    if not char.nextSeq then
        char.nextSeq = 0
    end
    if not char.uid then
        char.uid = CB.HashString(key)
    end

    local localizedClass, classToken = UnitClass("player")
    local factionGroup = nil
    if UnitFactionGroup then
        factionGroup = UnitFactionGroup("player")
    end
    local factionLabel = "部落"
    local factionValue = 2
    if factionGroup == "Alliance" then
        factionLabel = "联盟"
        factionValue = 1
    elseif factionGroup == "Horde" then
        factionLabel = "部落"
        factionValue = 2
    end

    char.info = {
        name = name,
        realm = realm,
        class = CLASS_TOKEN_NAMES[classToken] or localizedClass or "",
        classToken = classToken or "",
        faction = factionLabel,
        factionValue = factionValue,
        level = UnitLevel("player") or 0,
    }
    local previousKey = CB.currentKey
    CB.currentKey = key
    if previousKey ~= key or not CB.viewKey or not ChronoBookDB.characters[CB.viewKey] then
        CB.viewKey = key
        CB.page = 1
        CB.charPage = 1
    end
    return key, char
end

function CB:EnsureSession()
    if CB.ready then
        return
    end
    CB.ready = true
    local key, char = CB:UpdateCharacterInfo()
    if char then
        char.lastMoney = GetMoney()
    end
    if CB.OnSessionReady then
        CB:OnSessionReady()
    end
    return key, char
end

function CB:SetContext(source, duration)
    CB.context = { source = source, expires = time() + (duration or 10) }
end

function CB:GetContextSource()
    local context = CB.context
    if context and context.expires and context.expires >= time() then
        return context.source
    end
    return nil
end

function CB:ExpireContext(delay)
    if CB.context then
        CB.context.expires = time() + (delay or 3)
    end
end

function CB:ClearContext()
    CB.context = nil
end

local function ExtractLinkItemName(link)
    if type(link) ~= "string" then
        return nil
    end
    local name = link:match("|h%[(.-)%]|h") or link:match("%[(.-)%]")
    if name and name ~= "" then
        return name
    end
    return nil
end

local function GetContainerSlotsCompat(bag)
    if C_Container and C_Container.GetContainerNumSlots then
        local ok, count = pcall(C_Container.GetContainerNumSlots, bag)
        if ok then
            return tonumber(count) or 0
        end
    end
    if GetContainerNumSlots then
        local ok, count = pcall(GetContainerNumSlots, bag)
        if ok then
            return tonumber(count) or 0
        end
    end
    return 0
end

local function GetContainerItemCompat(bag, slot)
    if C_Container and C_Container.GetContainerItemInfo then
        local ok, info = pcall(C_Container.GetContainerItemInfo, bag, slot)
        if ok and type(info) == "table" then
            local link = info.itemLink or nil
            if not link and C_Container.GetContainerItemLink then
                local linkOk, result = pcall(C_Container.GetContainerItemLink, bag, slot)
                if linkOk then
                    link = result
                end
            end
            return link, tonumber(info.stackCount) or tonumber(info.count) or 1
        end
    end
    if C_Container and C_Container.GetContainerItemLink then
        local ok, link = pcall(C_Container.GetContainerItemLink, bag, slot)
        if ok and link then
            return link, 1
        end
    end
    if GetContainerItemLink then
        local ok, link = pcall(GetContainerItemLink, bag, slot)
        if ok and link then
            local count = 1
            if GetContainerItemInfo then
                local infoOk, _, stackCount = pcall(GetContainerItemInfo, bag, slot)
                if infoOk then
                    count = tonumber(stackCount) or 1
                end
            end
            return link, count
        end
    end
    if GetContainerItemInfo then
        local ok, info = pcall(GetContainerItemInfo, bag, slot)
        if ok and type(info) == "table" then
            return info.itemLink or nil, tonumber(info.stackCount) or tonumber(info.count) or 1
        end
    end
    return nil, 0
end

function CB:GetBagSnapshot()
    local snapshot = {}
    for bag = 0, 4 do
        local slotCount = GetContainerSlotsCompat(bag)
        for slot = 1, slotCount do
            local link, count = GetContainerItemCompat(bag, slot)
            local name = ExtractLinkItemName(link)
            if name then
                snapshot[name] = (snapshot[name] or 0) + (tonumber(count) or 1)
            end
        end
    end
    return snapshot
end

function CB:DiffBagItems(before, after)
    local bought, sold = {}, {}
    local names = {}
    local seen = {}
    for name in pairs(before or {}) do
        if not seen[name] then
            seen[name] = true
            table.insert(names, name)
        end
    end
    for name in pairs(after or {}) do
        if not seen[name] then
            seen[name] = true
            table.insert(names, name)
        end
    end
    table.sort(names)
    for _, name in ipairs(names) do
        local delta = (after[name] or 0) - (before[name] or 0)
        if delta > 0 then
            table.insert(bought, { name = name, count = delta })
        elseif delta < 0 then
            table.insert(sold, { name = name, count = -delta })
        end
    end
    return bought, sold
end

function CB:FormatBagItemChanges(changes)
    local parts = {}
    for index = 1, #changes do
        if index > 5 then
            table.insert(parts, "等" .. #changes .. "种")
            break
        end
        local change = changes[index]
        if change.count > 1 then
            table.insert(parts, change.name .. " x" .. change.count)
        else
            table.insert(parts, change.name)
        end
    end
    return table.concat(parts, "、")
end

function CB:ScanTradeItems()
    CB.tradeItems = CB.tradeItems or {}
    local function add(name)
        if type(name) == "string" and name ~= "" then
            CB.tradeItems[name] = true
        end
    end
    local function scan(getLink, getInfo)
        for index = 1, 7 do
            local link = nil
            if type(getLink) == "function" then
                local ok, result = pcall(getLink, index)
                if ok then
                    link = result
                end
            end
            local name = ExtractLinkItemName(link)
            if not name and type(getInfo) == "function" then
                local ok, result = pcall(getInfo, index)
                if ok and type(result) == "string" and result ~= "" then
                    name = result
                end
            end
            if name then
                add(name)
            end
        end
    end
    local playerLink = (C_Container and C_Container.GetTradePlayerItemLink) or GetTradePlayerItemLink
    local targetLink = (C_Container and C_Container.GetTradeTargetItemLink) or GetTradeTargetItemLink
    local playerInfo = (C_Container and C_Container.GetTradePlayerItemInfo) or GetTradePlayerItemInfo
    local targetInfo = (C_Container and C_Container.GetTradeTargetItemInfo) or GetTradeTargetItemInfo
    scan(playerLink, playerInfo)
    scan(targetLink, targetInfo)
end

function CB:BuildDeltaItemText(source, txType)
    if source == "trade" then
        local names = {}
        for name in pairs(CB.tradeItems or {}) do
            table.insert(names, name)
        end
        table.sort(names)
        CB.tradeItems = nil
        if #names > 0 then
            return table.concat(names, "、")
        end
        return nil
    end
    if source == "merchant" then
        local after = CB:GetBagSnapshot()
        local before = CB.merchantSnapshot or after
        CB.merchantSnapshot = after
        local bought, sold = CB:DiffBagItems(before, after)
        if txType == 2 and #bought > 0 then
            return CB:FormatBagItemChanges(bought)
        elseif txType == 1 and #sold > 0 then
            return CB:FormatBagItemChanges(sold)
        end
    end
    return nil
end

function CB:CategoryForDelta(source, txType)
    if source and CONTEXT_INFO[source] then
        local info = CONTEXT_INFO[source][txType]
        if info then
            return info[1], info[2]
        end
    end
    if txType == 1 then
        return "其他收入", "插件自动记录：金币收入"
    end
    return "其他支出", "插件自动记录：金币支出"
end

function CB:AddRecord(key, data)
    local char = ChronoBookDB.characters[key]
    if not char then
        return nil
    end
    if type(char.records) ~= "table" then
        char.records = {}
    end
    char.nextSeq = (char.nextSeq or 0) + 1
    local sequence = char.nextSeq
    local ts = data.ts or time()
    local externalId = data.externalId
    if not externalId then
        externalId = string.format("cb-%s-%d-%d", char.uid or "local", ts, sequence)
    end
    local txType = data.type == 2 and 2 or 1
    local amount = math.floor(tonumber(data.amountCopper) or 0)
    local note = Trim(data.note or "")
    local raidInstance = Trim(data.raidInstance or "")
    local item = Trim(data.item or "")
    local record = {
        externalId = externalId,
        type = txType,
        category = Trim(data.category or "") ~= ""
            and Trim(data.category)
            or (txType == 2 and "其他支出" or "其他收入"),
        amountCopper = amount,
        ts = ts,
        note = note ~= "" and note or nil,
        raidInstance = raidInstance ~= "" and raidInstance or nil,
        item = item ~= "" and item or nil,
        sourceType = data.sourceType or "manual",
    }
    table.insert(char.records, record)
    if CB.OnDataChanged then
        CB:OnDataChanged()
    end
    return record
end

function CB:RecordDelta(delta)
    local key = CB.currentKey
    if not key then
        return
    end
    local txType = delta > 0 and 1 or 2
    local amount = delta > 0 and delta or -delta
    if amount <= 0 then
        return
    end
    local source = CB:GetContextSource()
    local category, note = CB:CategoryForDelta(source, txType)
    local itemText = CB:BuildDeltaItemText(source, txType)
    CB:AddRecord(key, {
        type = txType,
        category = category,
        amountCopper = amount,
        ts = time(),
        note = note,
        item = itemText,
        sourceType = source or "money",
    })
end

function CB:OnPlayerMoney()
    if not CB.ready then
        CB:EnsureSession()
    end
    local key = CB.currentKey
    local char = key and ChronoBookDB.characters[key]
    if not char then
        return
    end
    local nowMoney = GetMoney()
    local lastMoney = char.lastMoney
    if lastMoney == nil then
        char.lastMoney = nowMoney
        return
    end
    local delta = nowMoney - lastMoney
    char.lastMoney = nowMoney
    if delta == 0 then
        return
    end
    CB:RecordDelta(delta)
end

function CB:DeleteRecordAt(key, index)
    local char = key and ChronoBookDB.characters[key]
    if not char or type(char.records) ~= "table" then
        return false
    end
    if index and char.records[index] then
        table.remove(char.records, index)
        if CB.OnDataChanged then
            CB:OnDataChanged()
        end
        return true
    end
    return false
end

function CB:GetCharacterKeys()
    local keys = {}
    for key in pairs(ChronoBookDB.characters) do
        keys[#keys + 1] = key
    end
    table.sort(keys)
    return keys
end

function CB:GetCharacterDisplayName(key)
    local char = ChronoBookDB.characters[key]
    if not char then
        return key
    end
    local info = char.info or {}
    local name = info.name or key
    local realm = info.realm or ""
    if realm ~= "" then
        return name .. "（" .. realm .. "）"
    end
    return name
end

local function BuildCharacterInfoLines(info, indent)
    local lines = {}
    table.insert(lines, indent .. "{")
    table.insert(lines, indent .. '  "name": ' .. CB.JsonString(info.name or "") .. ",")
    table.insert(lines, indent .. '  "server": ' .. CB.JsonString(info.realm or "") .. ",")
    table.insert(lines, indent .. '  "faction": ' .. CB.JsonString(info.faction or "部落") .. ",")
    table.insert(lines, indent .. '  "class": ' .. CB.JsonString(info.class or "") .. ",")
    table.insert(
        lines,
        indent .. '  "level": ' .. string.format("%d", tonumber(info.level) or 0)
    )
    table.insert(lines, indent .. "}")
    return lines
end

local function BuildRecordLine(record, indent)
    local parts = {}
    table.insert(parts, '"externalId": ' .. CB.JsonString(record.externalId or ""))
    table.insert(
        parts,
        '"type": ' .. CB.JsonString(record.type == 2 and "expense" or "income")
    )
    table.insert(parts, '"category": ' .. CB.JsonString(record.category or ""))
    table.insert(
        parts,
        '"amountCopper": ' .. tostring(math.floor(tonumber(record.amountCopper) or 0))
    )
    table.insert(
        parts,
        '"occurredAt": ' .. CB.JsonString(CB.FormatUtcIso(record.ts or 0))
    )
    if record.raidInstance and record.raidInstance ~= "" then
        table.insert(parts, '"raidInstance": ' .. CB.JsonString(record.raidInstance))
    end
    if record.note and record.note ~= "" then
        table.insert(parts, '"note": ' .. CB.JsonString(record.note))
    end
    if record.item and record.item ~= "" then
        table.insert(parts, '"item": ' .. CB.JsonString(record.item))
    end
    return indent .. "{ " .. table.concat(parts, ", ") .. " }"
end

local function BuildRecordsLines(records, indent)
    local lines = {}
    records = records or {}
    table.insert(lines, indent .. '"records": [')
    for index = 1, #records do
        local line = BuildRecordLine(records[index], indent .. "  ")
        if index < #records then
            line = line .. ","
        end
        table.insert(lines, line)
    end
    table.insert(lines, indent .. "]")
    return lines
end

function CB:BuildCharacterExport(key)
    local char = ChronoBookDB.characters[key]
    if not char then
        return nil
    end
    if key == CB.currentKey then
        CB:UpdateCharacterInfo()
        char = ChronoBookDB.characters[key]
    end
    local lines = {}
    table.insert(lines, "{")
    table.insert(lines, '  "schemaVersion": 1,')
    table.insert(lines, '  "mode": "personal",')
    table.insert(lines, '  "exportedAt": ' .. CB.JsonString(CB.FormatUtcIso(time())) .. ",")
    table.insert(lines, '  "source": "ChronoBookAddon",')
    table.insert(lines, '  "addonVersion": ' .. CB.JsonString(CB.VERSION) .. ",")
    table.insert(lines, '  "character": ')
    local infoLines = BuildCharacterInfoLines(char.info or {}, "  ")
    lines[#lines] = lines[#lines] .. Trim(infoLines[1])
    for index = 2, #infoLines do
        table.insert(lines, infoLines[index])
    end
    lines[#lines] = lines[#lines] .. ","
    for _, line in ipairs(BuildRecordsLines(char.records or {}, "  ")) do
        table.insert(lines, line)
    end
    table.insert(lines, "}")
    return table.concat(lines, "\n")
end

function CB:BuildAllCharactersExport()
    local keys = CB:GetCharacterKeys()
    local lines = {}
    table.insert(lines, "{")
    table.insert(lines, '  "schemaVersion": 1,')
    table.insert(lines, '  "mode": "personal",')
    table.insert(lines, '  "exportedAt": ' .. CB.JsonString(CB.FormatUtcIso(time())) .. ",")
    table.insert(lines, '  "source": "ChronoBookAddon",')
    table.insert(lines, '  "addonVersion": ' .. CB.JsonString(CB.VERSION) .. ",")
    table.insert(lines, '  "characters": [')
    for index = 1, #keys do
        local key = keys[index]
        local char = ChronoBookDB.characters[key]
        if key == CB.currentKey then
            CB:UpdateCharacterInfo()
            char = ChronoBookDB.characters[key]
        end
        table.insert(lines, "    {")
        table.insert(lines, '      "character": ')
        local infoLines = BuildCharacterInfoLines(char.info or {}, "      ")
        lines[#lines] = lines[#lines] .. Trim(infoLines[1])
        for infoIndex = 2, #infoLines do
            table.insert(lines, infoLines[infoIndex])
        end
        lines[#lines] = lines[#lines] .. ","
        for _, line in ipairs(BuildRecordsLines(char.records or {}, "      ")) do
            table.insert(lines, line)
        end
        local closing = "    }"
        if index < #keys then
            closing = closing .. ","
        end
        table.insert(lines, closing)
    end
    table.insert(lines, "  ]")
    table.insert(lines, "}")
    return table.concat(lines, "\n")
end

CB.EXPORT_PREFIX = "CBENC1:"
CB.EXPORT_KEY = "ChronoBook-Offline-Export-Key-2026-v1"

local function ByteXor(a, b)
    local result = 0
    local bitValue = 1
    while a > 0 or b > 0 do
        if (a % 2) ~= (b % 2) then
            result = result + bitValue
        end
        a = math.floor(a / 2)
        b = math.floor(b / 2)
        bitValue = bitValue * 2
    end
    return result
end

local function Rc4Hex(data, key)
    local s = {}
    for i = 0, 255 do
        s[i] = i
    end
    local j = 0
    local keyLength = #key
    for i = 0, 255 do
        local k = key:byte((i % keyLength) + 1)
        j = (j + s[i] + k) % 256
        s[i], s[j] = s[j], s[i]
    end
    local out = {}
    local i = 0
    j = 0
    for index = 1, #data do
        local byte = data:byte(index)
        i = (i + 1) % 256
        j = (j + s[i]) % 256
        s[i], s[j] = s[j], s[i]
        local keystream = s[(s[i] + s[j]) % 256]
        out[index] = string.format("%02x", ByteXor(byte, keystream))
    end
    return table.concat(out)
end

function CB:EncryptExport(plainText)
    return CB.EXPORT_PREFIX .. Rc4Hex(plainText or "", CB.EXPORT_KEY)
end

function CB:SaveExportPayload(encrypted, scope)
    if type(ChronoBookDB) ~= "table" then
        return
    end
    ChronoBookDB.exportPayload = encrypted
    ChronoBookDB.exportTime = time()
    ChronoBookDB.exportScope = scope
end

function CB:OnEvent(event, ...)
    if event == "ADDON_LOADED" then
        local addonName = ...
        if addonName == "ChronoBook" then
            CB:InitDB()
        end
    elseif event == "PLAYER_LOGIN" then
        CB:EnsureSession()
    elseif event == "PLAYER_ENTERING_WORLD" then
        if not CB.ready then
            CB:EnsureSession()
        else
            CB:UpdateCharacterInfo()
        end
    elseif event == "PLAYER_LEVEL_UP" then
        if CB.ready then
            CB:UpdateCharacterInfo()
        end
    elseif event == "PLAYER_LOGOUT" then
        if CB.ready then
            CB:UpdateCharacterInfo()
        end
    elseif event == "PLAYER_MONEY" then
        CB:OnPlayerMoney()
    elseif event == "TRADE_SHOW" then
        CB.tradeItems = {}
        CB:SetContext("trade", 180)
        CB:ScanTradeItems()
    elseif
        event == "TRADE_PLAYER_ITEM_CHANGED"
        or event == "TRADE_TARGET_ITEM_CHANGED"
        or event == "TRADE_ADDED"
    then
        if CB:GetContextSource() == "trade" or TradeFrame then
            CB:ScanTradeItems()
        end
    elseif event == "TRADE_CLOSED" then
        CB:ExpireContext(5)
    elseif event == "MAIL_SHOW" then
        CB:SetContext("mail", 300)
    elseif event == "MAIL_CLOSED" then
        CB:ClearContext()
    elseif event == "MAIL_SEND_SUCCESS" then
        CB:SetContext("mail", 10)
    elseif event == "MERCHANT_SHOW" then
        CB.merchantSnapshot = CB:GetBagSnapshot()
        CB:SetContext("merchant", 300)
    elseif event == "MERCHANT_CLOSED" then
        CB:ExpireContext(5)
    elseif event == "TAXIMAP_OPENED" then
        CB:SetContext("taxi", 120)
    elseif event == "TAXIMAP_CLOSED" then
        CB:ClearContext()
    elseif event == "TRAINER_SHOW" then
        CB:SetContext("trainer", 300)
    elseif event == "TRAINER_CLOSED" then
        CB:ClearContext()
    elseif event == "AUCTION_HOUSE_SHOW" then
        CB:SetContext("auction", 300)
    elseif event == "AUCTION_HOUSE_CLOSED" then
        CB:ClearContext()
    elseif
        event == "AUCTION_ITEM_LIST_UPDATE"
        or event == "AUCTION_BIDDER_LIST_UPDATE"
        or event == "AUCTION_OWNED_LIST_UPDATE"
    then
        local active = CB:GetContextSource()
        if active ~= "trade" and active ~= "mail" then
            CB:SetContext("auction", 30)
        end
    elseif event == "QUEST_TURNED_IN" then
        CB:SetContext("quest", 5)
    elseif event == "CHAT_MSG_MONEY" then
        if not CB:GetContextSource() then
            CB:SetContext("loot", 6)
        end
    end
end

function CB:InitEvents()
    if CB.eventFrame then
        return
    end
    local frame = CreateFrame("Frame")
    frame:SetScript("OnEvent", function(_, event, ...)
        CB:OnEvent(event, ...)
    end)
    for _, event in ipairs(EVENTS) do
        pcall(function()
            frame:RegisterEvent(event)
        end)
    end
    CB.eventFrame = frame
end

CB:InitDB()
CB:InitEvents()
