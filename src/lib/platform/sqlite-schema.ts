/**
 * Schema SQLite canonico condiviso tra versione Server (better-sqlite3 su Docker)
 * e versione Standalone Mobile (Capacitor SQLite su Android / iOS).
 * Nessuna dipendenza da Node.js (fs, path, crypto) in questo file.
 */
export const CORE_SQLITE_SCHEMA = `
    CREATE TABLE IF NOT EXISTS Campaign (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        setting TEXT NOT NULL,
        description TEXT,
        summary TEXT,
        global_compendium TEXT,
        active_arc_label TEXT DEFAULT 'Arco Narrativo Attivo',
        player_characters TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS StoryArc (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        title TEXT NOT NULL,
        summary TEXT,
        world_impact TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        order_index INTEGER NOT NULL DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Session (
        id TEXT PRIMARY KEY,
        session_number INTEGER NOT NULL,
        title TEXT NOT NULL,
        notes TEXT,
        xp_award INTEGER DEFAULT 0,
        source TEXT NOT NULL DEFAULT 'generated',
        is_archived BOOLEAN NOT NULL DEFAULT 0,
        is_summarized BOOLEAN NOT NULL DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        campaignId TEXT NOT NULL,
        arcId TEXT,
        is_read BOOLEAN NOT NULL DEFAULT 0,
        loot_scanned BOOLEAN NOT NULL DEFAULT 0,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        FOREIGN KEY (arcId) REFERENCES StoryArc (id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS MagicItem (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT,
        rarity TEXT,
        attunement TEXT,
        description TEXT,
        cost TEXT,
        damage TEXT,
        weight TEXT,
        mastery TEXT,
        techType TEXT,
        imageUrl TEXT,
        thumbnailUrl TEXT,
        source TEXT DEFAULT 'created',
        campaignId TEXT NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        UNIQUE(name, campaignId)
    );

    CREATE TABLE IF NOT EXISTS Monster (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT,
        armorClass TEXT,
        hitPoints TEXT,
        challenge TEXT,
        description TEXT,
        imageUrl TEXT,
        thumbnailUrl TEXT,
        campaignId TEXT NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        UNIQUE(name, campaignId)
    );

    CREATE TABLE IF NOT EXISTS SessionLoot (
        sessionId TEXT NOT NULL,
        entityId TEXT NOT NULL,
        entityType TEXT NOT NULL,
        PRIMARY KEY (sessionId, entityId),
        FOREIGN KEY (sessionId) REFERENCES Session (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Reward (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        sessionId TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        FOREIGN KEY (sessionId) REFERENCES Session (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS CharacterEvent (
        id TEXT PRIMARY KEY,
        characterId TEXT NOT NULL,
        characterType TEXT NOT NULL,
        sessionId TEXT NOT NULL,
        campaignId TEXT NOT NULL,
        eventDescription TEXT NOT NULL,
        order_index INTEGER DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sessionId) REFERENCES Session (id) ON DELETE CASCADE,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS PlayerCharacter (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        class TEXT,
        archetype TEXT,
        strength INTEGER,
        dexterity INTEGER,
        constitution INTEGER,
        intelligence INTEGER,
        wisdom INTEGER,
        charisma INTEGER,
        background TEXT,
        imageUrl TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        campaignId TEXT NOT NULL,
        race TEXT,
        level INTEGER,
        hitPoints INTEGER,
        armorClass INTEGER,
        skills TEXT,
        spells TEXT,
        pact TEXT,
        school TEXT,
        domain TEXT,
        traits TEXT,
        ideals TEXT,
        bonds TEXT,
        flaws TEXT,
        experiencePoints INTEGER DEFAULT 0,
        sheetData TEXT,
        ownerDeviceId TEXT,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS CustomSpell (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        level TEXT,
        school TEXT,
        casting_time TEXT,
        range TEXT,
        components TEXT,
        duration TEXT,
        description TEXT,
        classes TEXT,
        campaignId TEXT NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        UNIQUE(name, campaignId)
    );

    CREATE TABLE IF NOT EXISTS CustomSkill (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        ability TEXT,
        description TEXT,
        campaignId TEXT NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        UNIQUE(name, campaignId)
    );

    CREATE TABLE IF NOT EXISTS PossessedItems (
        campaignId TEXT NOT NULL,
        itemName TEXT NOT NULL,
        PRIMARY KEY (campaignId, itemName),
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS LetterPreset (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        settings TEXT NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS AppSetting (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS Shop (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        name TEXT NOT NULL,
        owner TEXT,
        description TEXT,
        inventory TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS WorldLocation (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        name TEXT NOT NULL,
        scale TEXT,
        style TEXT,
        atmosphere TEXT,
        details TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS CampaignMap (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        sessionId TEXT,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Dungeon',
        width INTEGER NOT NULL DEFAULT 1600,
        height INTEGER NOT NULL DEFAULT 1120,
        projectData TEXT NOT NULL,
        thumbnailDataUrl TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Npc (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        name TEXT NOT NULL,
        race TEXT,
        gender TEXT,
        age TEXT,
        status TEXT,
        alignment TEXT,
        details TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Combat (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        name TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        details TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS MasterChatMessage (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        sender TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS HomebrewRule (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        category TEXT DEFAULT 'Generale',
        isActive BOOLEAN NOT NULL DEFAULT 1,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS CharacterBackpackItem (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        characterId TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'gear',
        rarity TEXT,
        quantity INTEGER NOT NULL DEFAULT 1,
        charges TEXT,
        cost TEXT,
        damage TEXT,
        weight TEXT,
        mastery TEXT,
        properties TEXT,
        description TEXT,
        imageUrl TEXT,
        isEquipped BOOLEAN DEFAULT 0,
        slot TEXT,
        storageLocation TEXT DEFAULT 'zaino',
        source TEXT DEFAULT 'player_added',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
        FOREIGN KEY (characterId) REFERENCES PlayerCharacter (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS LoreEntry (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        subtitle TEXT,
        content TEXT NOT NULL,
        tags TEXT,
        sourceUrl TEXT,
        era TEXT,
        year_dr TEXT,
        chronology_order INTEGER DEFAULT 0,
        status TEXT DEFAULT 'canonical',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS LoreVersion (
        id TEXT PRIMARY KEY,
        entryId TEXT NOT NULL,
        campaignId TEXT NOT NULL,
        versionNumber INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        subtitle TEXT,
        category TEXT NOT NULL,
        content TEXT NOT NULL,
        tags TEXT,
        era TEXT,
        year_dr TEXT,
        changeSummary TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (entryId) REFERENCES LoreEntry (id) ON DELETE CASCADE,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS SystemPrompt (
        slug TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        defaultContent TEXT NOT NULL,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ApiUsage (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        service TEXT NOT NULL,
        status TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS SystemSetting (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS Device (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'player',
        blocked_views TEXT DEFAULT '[]',
        blocked_npcs TEXT DEFAULT '[]',
        blocked_locations TEXT DEFAULT '[]',
        is_blocked BOOLEAN DEFAULT 0,
        last_active DATETIME DEFAULT CURRENT_TIMESTAMP,
        campaignId TEXT,
        ip_address TEXT,
        network_name TEXT,
        userAgent TEXT,
        use_custom_views BOOLEAN DEFAULT 0,
        character_name TEXT,
        assigned_pc_id TEXT,
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS PlayerMessage (
        id TEXT PRIMARY KEY,
        campaignId TEXT,
        targetDeviceId TEXT,
        targetPcName TEXT,
        senderDeviceId TEXT,
        senderRole TEXT DEFAULT 'master',
        senderName TEXT NOT NULL,
        content TEXT NOT NULL,
        isRead BOOLEAN DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS Bastion (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        playerCharacterId TEXT NOT NULL,
        name TEXT NOT NULL,
        locationId TEXT,
        description TEXT,
        imageUrl TEXT,
        characterLevel INTEGER NOT NULL DEFAULT 5,
        hasDefensiveWalls BOOLEAN DEFAULT 0,
        wallSquares INTEGER DEFAULT 0,
        armoryStocked BOOLEAN DEFAULT 0,
        defendersCount INTEGER DEFAULT 0,
        facilitiesJson TEXT DEFAULT '[]',
        basicFacilitiesJson TEXT DEFAULT '[]',
        productionQueueJson TEXT DEFAULT '[]',
        completedItemsJson TEXT DEFAULT '[]',
        treasuryGp INTEGER DEFAULT 0,
        currentDay INTEGER DEFAULT 0,
        currentTurn INTEGER DEFAULT 0,
        missedTurns INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active',
        eventLogJson TEXT DEFAULT '[]',
        notes TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (campaignId, playerCharacterId),
        FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_storyarc_campaign ON StoryArc (campaignId, status);
    CREATE INDEX IF NOT EXISTS idx_session_campaign ON Session (campaignId, is_archived, session_number);
    CREATE INDEX IF NOT EXISTS idx_session_arc ON Session (arcId);
    CREATE INDEX IF NOT EXISTS idx_magicitem_campaign ON MagicItem (campaignId);
    CREATE INDEX IF NOT EXISTS idx_monster_campaign ON Monster (campaignId);
    CREATE INDEX IF NOT EXISTS idx_sessionloot_session ON SessionLoot (sessionId);
    CREATE INDEX IF NOT EXISTS idx_reward_campaign ON Reward (campaignId);
    CREATE INDEX IF NOT EXISTS idx_characterevent_session ON CharacterEvent (sessionId);
    CREATE INDEX IF NOT EXISTS idx_characterevent_char ON CharacterEvent (characterId, characterType, order_index);
    CREATE INDEX IF NOT EXISTS idx_playercharacter_campaign ON PlayerCharacter (campaignId);
    CREATE INDEX IF NOT EXISTS idx_customspell_campaign ON CustomSpell (campaignId);
    CREATE INDEX IF NOT EXISTS idx_customskill_campaign ON CustomSkill (campaignId);
    CREATE INDEX IF NOT EXISTS idx_shop_campaign ON Shop (campaignId);
    CREATE INDEX IF NOT EXISTS idx_worldloc_campaign ON WorldLocation (campaignId);
    CREATE INDEX IF NOT EXISTS idx_bastion_campaign ON Bastion (campaignId);
    CREATE INDEX IF NOT EXISTS idx_bastion_pc ON Bastion (playerCharacterId);
    CREATE INDEX IF NOT EXISTS idx_campaignmap_campaign ON CampaignMap (campaignId, updatedAt DESC);
    CREATE INDEX IF NOT EXISTS idx_campaignmap_session ON CampaignMap (sessionId, updatedAt DESC);
    CREATE INDEX IF NOT EXISTS idx_npc_campaign ON Npc (campaignId);
    CREATE INDEX IF NOT EXISTS idx_combat_campaign ON Combat (campaignId);
    CREATE INDEX IF NOT EXISTS idx_homebrew_campaign ON HomebrewRule (campaignId, isActive);
    CREATE INDEX IF NOT EXISTS idx_lore_campaign ON LoreEntry (campaignId, category);
    CREATE INDEX IF NOT EXISTS idx_lore_chronology ON LoreEntry (campaignId, chronology_order);
    CREATE INDEX IF NOT EXISTS idx_loreversion_entry ON LoreVersion (entryId, versionNumber DESC);
    CREATE INDEX IF NOT EXISTS idx_apiusage_timestamp ON ApiUsage (timestamp);
    CREATE INDEX IF NOT EXISTS idx_playermessage_target ON PlayerMessage (campaignId, targetDeviceId, createdAt DESC);
    CREATE INDEX IF NOT EXISTS idx_playermessage_sender ON PlayerMessage (campaignId, senderDeviceId, createdAt DESC);
`;

export const SYSTEM_CAMPAIGN_SEED_SQL = `
    INSERT OR IGNORE INTO Campaign (id, name, setting, description, summary)
    VALUES ('system', 'Sistema', 'Compendio Globale', 'Campagna tecnica per i dati condivisi', 'Archivio globale dei dati di gioco.');
`;
