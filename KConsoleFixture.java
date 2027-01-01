package games.panem;

import com.mojang.authlib.GameProfile;
import io.netty.buffer.Unpooled;
import java.util.UUID;
import net.minecraft.core.BlockPos;
import net.minecraft.gametest.framework.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.AABB;
import net.minecraftforge.common.util.FakePlayer;
import net.minecraftforge.gametest.GameTestHolder;
import net.minecraftforge.gametest.PrefixGameTestTemplate;

/** Server-side K console checks on a disposable Forge GameTest world: terrain tiles, mutts, arena weather, command clutter. */
@GameTestHolder("capitol_broadcast")
@PrefixGameTestTemplate(false)
public class KConsoleFixture {
    static void check(GameTestHelper helper, boolean ok, String what) {
        System.out.println("[KConsoleFixture] " + (ok ? "PASS " : "FAIL ") + what);
        helper.assertTrue(ok, what);
    }

    @GameTest(template = "empty", timeoutTicks = 400)
    public static void console(GameTestHelper helper) throws Exception {
        var world = helper.getLevel();
        var server = world.getServer();
        var dispatcher = server.getCommands().getDispatcher();
        var op = server.createCommandSourceStack().withSuppressedOutput();
        String[] last = {""};
        if (server.getScoreboard().getObjective("hg.sys") == null) dispatcher.execute("scoreboard objectives add hg.sys dummy", op);
        for (String v : new String[]{"#phase 2", "#arena_op 0", "#ready 1", "#radius 64"})
            dispatcher.execute("scoreboard players set " + v.split(" ")[0] + " hg.sys " + v.split(" ")[1], op);
        try { dispatcher.execute("difficulty normal", op); } catch (Exception alreadyNormal) { /* GameTest worlds start on normal */ }
        dispatcher.execute("weather clear", op);
        // An isolated pad high above the generated terrain (the GameTest world is not flat).
        var base = helper.absolutePos(BlockPos.ZERO);
        int y0 = world.getMaxBuildHeight() - 60;
        // Align the pad to chunk-local (8, 8): TrackerJackers rejects spawn points near chunk edges.
        var c = new BlockPos(base.getX() + Math.floorMod(8 - (base.getX() & 15), 16), y0,
            base.getZ() + Math.floorMod(8 - (base.getZ() & 15), 16));
        for (int dx = -24; dx <= 24; dx++) for (int dz = -24; dz <= 24; dz++) {
            world.setBlockAndUpdate(new BlockPos(c.getX() + dx, y0, c.getZ() + dz), Blocks.STONE.defaultBlockState());
            for (int up = 1; up <= 5; up++) world.setBlockAndUpdate(new BlockPos(c.getX() + dx, y0 + up, c.getZ() + dz), Blocks.AIR.defaultBlockState());
        }
        var water = new BlockPos(c.getX() + 6, y0, c.getZ() + 6);
        for (int dx = -2; dx <= 2; dx++) for (int dz = -2; dz <= 2; dz++)
            world.setBlockAndUpdate(water.offset(dx, 1, dz), Math.abs(dx) < 2 && Math.abs(dz) < 2
                ? Blocks.WATER.defaultBlockState() : Blocks.STONE.defaultBlockState());
        var grass = new BlockPos(c.getX() - 6, y0, c.getZ() - 6);
        world.setBlockAndUpdate(grass, Blocks.GRASS_BLOCK.defaultBlockState());
        var origin = new net.minecraft.nbt.ListTag();
        for (double n : new double[]{c.getX() + 0.5, y0 + 1, c.getZ() + 0.5}) origin.add(net.minecraft.nbt.DoubleTag.valueOf(n));
        var arenaId = new net.minecraft.resources.ResourceLocation("hg", "arena");
        var arena = server.getCommandStorage().get(arenaId);
        arena.put("origin", origin);
        server.getCommandStorage().set(arenaId, arena);

        var staff = new FakePlayer(world, new GameProfile(UUID.randomUUID(), "FixtureStaff")) {
            @Override protected int getPermissionLevel() { return 2; }
            @Override public net.minecraft.server.MinecraftServer getServer() { return world.getServer(); }
            @Override public void sendSystemMessage(Component m) { last[0] = m.getString(); }
        };
        staff.addTag("hg.staff");
        staff.setGameMode(GameType.ADVENTURE);
        var tribute = new FakePlayer(world, new GameProfile(UUID.randomUUID(), "FixtureTribute")) {
            @Override public net.minecraft.server.MinecraftServer getServer() { return world.getServer(); }
        };
        tribute.setGameMode(GameType.SURVIVAL);
        for (String tag : new String[]{"hg.player", "hg.alive", "hg.released"}) tribute.addTag(tag);
        tribute.moveTo(c.getX() + 0.5, y0 + 1, c.getZ() + 0.5, 0, 0);
        world.addNewPlayer(tribute);

        // 1. Terrain tiles (staff-only, loaded chunks only)
        check(helper, TrackerJackers.staff(staff) && !TrackerJackers.staff(tribute), "only staff pass the map gate");
        int[] w = pixel(world, water), g = pixel(world, grass), s = pixel(world, c.offset(3, 0, 3));
        check(helper, w[2] > w[0] + 40 && w[2] > w[1], "water renders blue " + java.util.Arrays.toString(w));
        check(helper, g[1] > g[0] && g[1] > g[2], "grass renders green " + java.util.Arrays.toString(g));
        check(helper, Math.abs(s[0] - s[1]) < 12 && Math.abs(s[1] - s[2]) < 12, "stone renders grey " + java.util.Arrays.toString(s));
        var terrain = new TerrainTiles();
        var packet = terrain.collect(staff, world, c.getX(), c.getZ(), 64, ArenaBorder.HIDDEN, server.getTickCount());
        check(helper, packet != null && !packet.tiles().isEmpty() && packet.tiles().size() <= TerrainTiles.MAX_TILES, "tiles collected within budget");
        var buf = new FriendlyByteBuf(Unpooled.buffer());
        packet.write(buf);
        var copy = TerrainTiles.Packet.read(buf);
        check(helper, copy.tiles().size() == packet.tiles().size()
            && java.util.Arrays.equals(copy.tiles().get(0).rgb(), packet.tiles().get(0).rgb()), "tile packet round-trips");
        int farX = c.getX() + 800_000;
        check(helper, terrain.collect(staff, world, farX, c.getZ(), 64, ArenaBorder.HIDDEN, server.getTickCount()) == null
            && world.getChunkSource().getChunkNow(farX >> 4, c.getZ() >> 4) == null, "unloaded arena sends nothing and loads nothing");
        var farScan = new TerrainTiles();
        var farBorder = new ArenaBorder(farX + 0.5, c.getZ() + 0.5, 64);
        for (int i = 0; i < 40; i++) farScan.collect(staff, world, farX, c.getZ(), 64, farBorder, server.getTickCount() + i * 21);
        check(helper, world.getChunkSource().getChunkNow(farX >> 4, c.getZ() >> 4) == null
            && !world.getChunkSource().chunkMap.read(new net.minecraft.world.level.ChunkPos(farX >> 4, c.getZ() >> 4)).join().isPresent(),
            "arena pre-scan never generates missing chunks");

        // 1b. Anti-dig bedrock layer: column logic on a scratch strip
        {
            int bx = c.getX() + 40, bz = c.getZ(), by0 = c.getY() + 20;
            java.util.function.BiConsumer<Integer, net.minecraft.world.level.block.state.BlockState> col = null;
            net.minecraft.world.level.block.state.BlockState STONE = net.minecraft.world.level.block.Blocks.STONE.defaultBlockState(),
                AIR = net.minecraft.world.level.block.Blocks.AIR.defaultBlockState(),
                GRASS = net.minecraft.world.level.block.Blocks.GRASS_BLOCK.defaultBlockState(),
                LOG = net.minecraft.world.level.block.Blocks.OAK_LOG.defaultBlockState(),
                LEAVES = net.minecraft.world.level.block.Blocks.OAK_LEAVES.defaultBlockState(),
                SAND = net.minecraft.world.level.block.Blocks.SAND.defaultBlockState(),
                WATER = net.minecraft.world.level.block.Blocks.WATER.defaultBlockState(),
                PLANKS = net.minecraft.world.level.block.Blocks.OAK_PLANKS.defaultBlockState(),
                BEDROCK = net.minecraft.world.level.block.Blocks.BEDROCK.defaultBlockState();
            for (int i = 0; i < 6; i++) for (int y = by0 - 12; y <= by0 + 8; y++)
                world.setBlock(new BlockPos(bx + i * 2, y, bz), y <= by0 ? STONE : AIR, 2);
            world.setBlock(new BlockPos(bx, by0, bz), GRASS, 2);                                   // A plain
            world.setBlock(new BlockPos(bx + 2, by0, bz), GRASS, 2);                               // B tree
            for (int y = 1; y <= 4; y++) world.setBlock(new BlockPos(bx + 2, by0 + y, bz), LOG, 2);
            world.setBlock(new BlockPos(bx + 2, by0 + 5, bz), LEAVES, 2);
            world.setBlock(new BlockPos(bx + 4, by0 - 3, bz), SAND, 2);                            // C water
            for (int y = -2; y <= 0; y++) world.setBlock(new BlockPos(bx + 4, by0 + y, bz), WATER, 2);
            world.setBlock(new BlockPos(bx + 6, by0, bz), GRASS, 2);                               // D roof
            world.setBlock(new BlockPos(bx + 6, by0 + 3, bz), PLANKS, 2);
            world.setBlock(new BlockPos(bx + 8, by0, bz), GRASS, 2);                               // E built below
            world.setBlock(new BlockPos(bx + 8, by0 - 2, bz), PLANKS, 2);
            world.setBlock(new BlockPos(bx + 10, by0, bz), GRASS, 2);                              // F cave
            for (int y = -6; y <= -3; y++) world.setBlock(new BlockPos(bx + 10, by0 + y, bz), AIR, 2);
            var chunkA = world.getChunkAt(new BlockPos(bx, by0, bz));
            check(helper, ArenaBedrock.column(world, chunkA, bx, bz, true) == ArenaBedrock.Column.PLACED
                && !world.getBlockState(new BlockPos(bx, by0 - 4, bz)).is(net.minecraft.world.level.block.Blocks.BEDROCK), "bedrock dry run changes nothing");
            int[] dxs = {0, 2, 4, 6, 8, 10};
            var results = new java.util.ArrayList<ArenaBedrock.Column>();
            for (int dx : dxs) results.add(ArenaBedrock.column(world, world.getChunkAt(new BlockPos(bx + dx, by0, bz)), bx + dx, bz, false));
            java.util.function.BiPredicate<Integer,Integer> bed = (dx, y) -> world.getBlockState(new BlockPos(bx + dx, y, bz)).is(net.minecraft.world.level.block.Blocks.BEDROCK);
            check(helper, bed.test(0, by0 - 4) && !bed.test(0, by0 - 3) && !bed.test(0, by0 - 5), "bedrock 4 below plain ground " + results);
            check(helper, bed.test(2, by0 - 4) && world.getBlockState(new BlockPos(bx + 2, by0 + 1, bz)).is(net.minecraft.world.level.block.Blocks.OAK_LOG), "tree column follows the ground, tree untouched");
            check(helper, bed.test(4, by0 - 7) && world.getBlockState(new BlockPos(bx + 4, by0 - 2, bz)).getFluidState().isSource(), "ocean floor stays reachable (bedrock 4 below the sand)");
            check(helper, bed.test(6, by0 - 4) && world.getBlockState(new BlockPos(bx + 6, by0 + 3, bz)).is(net.minecraft.world.level.block.Blocks.OAK_PLANKS), "roofs ignored, house untouched");
            check(helper, results.get(4) == ArenaBedrock.Column.BUILT && !bed.test(8, by0 - 4), "built block under the ground: column skipped");
            check(helper, bed.test(10, by0 - 4), "cave sealed at the layer");
            check(helper, ArenaBedrock.column(world, chunkA, bx, bz, false) == ArenaBedrock.Column.ALREADY, "second run is a no-op");
            var keep = java.util.List.of(new double[]{bx + 0.5, bz + 0.5, 3, 1});
            check(helper, ArenaBedrock.isProtected(keep, bx + 2.5, bz + 0.5) && !ArenaBedrock.isProtected(keep, bx + 6.5, bz + 0.5), "pedestal keep radius");
            int farB = c.getX() + 900_000;
            check(helper, ArenaBedrock.loadExisting(world, new net.minecraft.world.level.ChunkPos(farB >> 4, bz >> 4)) == null
                && world.getChunkSource().getChunkNow(farB >> 4, bz >> 4) == null, "bedrock tool never generates chunks");
        }

        // 2. Mutts through the mod's own TrackerJackers instance
        var trackers = CapitolBroadcast.trackerJackers();
        var box = new AABB(c).inflate(40);
        java.util.function.IntSupplier mutts = () -> world.getEntitiesOfClass(Mob.class, box,
            m -> m.isAlive() && m.getTags().contains("capitol.mutt")).size();
        check(helper, mutts.getAsInt() == 0, "review/cancel alone spawns nothing");
        dispatcher.execute("scoreboard players set #phase hg.sys 1", op);
        trackers.handle(new TrackerJackers.Action(tribute.getUUID(), TrackerJackers.Species.WOLF, 3), staff, tribute);
        check(helper, mutts.getAsInt() == 0 && last[0].contains("live match"), "deploy refused before the match is live: " + last[0]);
        dispatcher.execute("scoreboard players set #phase hg.sys 2", op);
        helper.runAfterDelay(25, () -> {
            trackers.handle(new TrackerJackers.Action(tribute.getUUID(), TrackerJackers.Species.WOLF, 3), staff, tribute);
            check(helper, mutts.getAsInt() == 3 && trackers.count() == 3, "3 wolves spawned: " + last[0]);
            trackers.handle(new TrackerJackers.Action(null, TrackerJackers.Species.BEE, 0), staff, null);
            check(helper, mutts.getAsInt() == 0 && trackers.count() == 0, "clear removed the wave: " + last[0]);

            // 3. Arena visual weather never changes the real weather
            ArenaConditions.handle(staff, ArenaConditions.Action.WEATHER_THUNDER_HOLD, null);
            check(helper, last[0].contains("THUNDER") && !world.isRaining() && !world.isThundering(),
                "arena thunder applied visually, real weather still clear: " + last[0]);
        });
        int boltsBefore = ArenaConditions.visualBolts();
        helper.runAfterDelay(230, () -> {
            check(helper, ArenaConditions.visualBolts() > boltsBefore, "client-only lightning bolts sent to the arena viewer");
            check(helper, !world.isRaining() && !world.isThundering(), "real Overworld weather unchanged after 200 ticks");
            ArenaConditions.handle(staff, ArenaConditions.Action.STOP, null);
            check(helper, last[0].contains("native weather"), "stop restores native weather: " + last[0]);
            ArenaConditions.handle(staff, ArenaConditions.Action.STATUS, null);
            check(helper, (last[0].contains("No arena atmosphere override") || last[0].contains("Arena weather: native")), "no override after stop: " + last[0]);
            ArenaConditions.handle(tribute, ArenaConditions.Action.WEATHER_RAIN, null);
            check(helper, !world.isRaining(), "tribute cannot drive arena weather");

            // 4. Command clutter
            try {
                var parse = dispatcher.parse("function hg", op);
                var names = dispatcher.getCompletionSuggestions(parse).join().getList().stream().map(x -> x.getText()).toList();
                check(helper, names.contains("hg:status") && names.contains("hgc:stop"), "fallbacks suggested " + names);
                check(helper, names.stream().noneMatch(n -> n.contains("internal") || n.equals("hgc:demo") || n.equals("hg:setup")),
                    "internal, duplicate and fixture-only functions hidden " + names);
                dispatcher.execute("function hg:internal/probe", op);
                var probe = server.getScoreboard().getOrCreatePlayerScore("#probe", server.getScoreboard().getObjective("hg.sys")).getScore();
                check(helper, probe == 1, "hidden function still runs when typed");
                var tributeSource = tribute.createCommandSourceStack();
                check(helper, !dispatcher.getRoot().getChild("function").canUse(tributeSource)
                    && !dispatcher.getRoot().getChild("capitolv8").canUse(tributeSource), "tribute cannot run /function or K V8 controls");
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
            helper.succeed();
        });
    }

    private static int[] pixel(net.minecraft.server.level.ServerLevel world, BlockPos at) {
        var tile = TerrainTiles.render(world, world.getChunkAt(at));
        int i = ((at.getZ() & 15) * 16 + (at.getX() & 15)) * 3;
        return new int[]{tile.rgb()[i] & 0xFF, tile.rgb()[i + 1] & 0xFF, tile.rgb()[i + 2] & 0xFF};
    }

    /** Mob-spawn policy: natural spawning globally off (gamerule), deliberate Gamemaker spawns still work. */
    @GameTest(template = "empty", timeoutTicks = 600)
    public static void mobPolicy(GameTestHelper helper) throws Exception {
        var world = helper.getLevel();
        var server = world.getServer();
        var dispatcher = server.getCommands().getDispatcher();
        var op = server.createCommandSourceStack().withSuppressedOutput();
        String[] last = {""};
        if (server.getScoreboard().getObjective("hg.sys") == null) dispatcher.execute("scoreboard objectives add hg.sys dummy", op);
        for (String v : new String[]{"#phase 2", "#arena_op 0", "#ready 1", "#radius 64"})
            dispatcher.execute("scoreboard players set " + v.split(" ")[0] + " hg.sys " + v.split(" ")[1], op);
        try { dispatcher.execute("difficulty normal", op); } catch (Exception alreadyNormal) { /* GameTest worlds start on normal */ }
        // Isolated stone pad high above generated terrain, like the console test.
        var base = helper.absolutePos(BlockPos.ZERO);
        int y0 = world.getMaxBuildHeight() - 60;
        // Align to chunk-local (8, 8): TrackerJackers rejects spawn points near chunk edges.
        var c = new BlockPos(base.getX() + Math.floorMod(8 - (base.getX() & 15), 16), y0,
            base.getZ() + Math.floorMod(8 - (base.getZ() & 15), 16));
        for (int dx = -24; dx <= 24; dx++) for (int dz = -24; dz <= 24; dz++) {
            world.setBlockAndUpdate(new BlockPos(c.getX() + dx, y0, c.getZ() + dz), Blocks.STONE.defaultBlockState());
            for (int up = 1; up <= 5; up++) world.setBlockAndUpdate(new BlockPos(c.getX() + dx, y0 + up, c.getZ() + dz), Blocks.AIR.defaultBlockState());
        }
        var origin = new net.minecraft.nbt.ListTag();
        for (double n : new double[]{c.getX() + 0.5, y0 + 1, c.getZ() + 0.5}) origin.add(net.minecraft.nbt.DoubleTag.valueOf(n));
        var arenaId = new net.minecraft.resources.ResourceLocation("hg", "arena");
        var arena = server.getCommandStorage().get(arenaId);
        arena.put("origin", origin);
        server.getCommandStorage().set(arenaId, arena);

        var staff = new FakePlayer(world, new GameProfile(UUID.randomUUID(), "PolicyStaff")) {
            @Override protected int getPermissionLevel() { return 2; }
            @Override public net.minecraft.server.MinecraftServer getServer() { return world.getServer(); }
            @Override public void sendSystemMessage(Component m) { last[0] = m.getString(); }
        };
        staff.addTag("hg.staff");
        staff.setGameMode(GameType.ADVENTURE);
        var tribute = new FakePlayer(world, new GameProfile(UUID.randomUUID(), "PolicyTribute")) {
            @Override public net.minecraft.server.MinecraftServer getServer() { return world.getServer(); }
        };
        tribute.setGameMode(GameType.SURVIVAL);
        for (String tag : new String[]{"hg.player", "hg.alive", "hg.released"}) tribute.addTag(tag);
        tribute.moveTo(c.getX() + 0.5, y0 + 1, c.getZ() + 0.5, 0, 0);
        world.addNewPlayer(tribute);

        var rules = world.getGameRules();
        var hgSys = server.getScoreboard().getOrCreateObjective("hg.sys");
        // Own instance: the console test's shared singleton runs in the same batch.
        var box = new AABB(c).inflate(24);
        java.util.function.IntSupplier deliberate = () -> world.getEntitiesOfClass(Mob.class, box,
            m -> m.isAlive() && m.getTags().contains("capitol.mutt")).size();
        java.util.function.IntSupplier natural = () -> world.getEntitiesOfClass(Mob.class, box,
            m -> m.isAlive() && !m.getTags().contains("capitol.mutt")).size();

        // Policy on: mirror hg:arena/build (save the previous value, then disable), like teardown restores it.
        dispatcher.execute("gamerule doMobSpawning true", op);
        dispatcher.execute("execute store result score #mobs hg.sys run gamerule doMobSpawning", op);
        check(helper, server.getScoreboard().getOrCreatePlayerScore("#mobs", hgSys).getScore() == 1
            && rules.getBoolean(net.minecraft.world.level.GameRules.RULE_DOMOBSPAWNING), "gamerule save mirrors hg:arena/build");
        dispatcher.execute("gamerule doMobSpawning false", op);
        check(helper, !rules.getBoolean(net.minecraft.world.level.GameRules.RULE_DOMOBSPAWNING), "natural spawning globally disabled");

        // Deliberate Gamemaker wave still spawns while natural spawning is off (after the GameTest chunks settle).
        var trackers = new TrackerJackers();
        helper.runAfterDelay(25, () -> {
            trackers.handle(new TrackerJackers.Action(tribute.getUUID(), TrackerJackers.Species.WOLF, 3), staff, tribute);
            check(helper, deliberate.getAsInt() == 3 && trackers.count() == 3, "Gamemaker wave spawned with spawning off: " + last[0]);
            try {
                dispatcher.execute("summon minecraft:sheep " + (c.getX() + 0.5) + " " + (y0 + 1) + " " + (c.getZ() + 8.5), op);
                check(helper, natural.getAsInt() == 1, "deliberate /summon also bypasses the gamerule");
                dispatcher.execute("execute positioned " + (c.getX() + 0.5) + " " + (y0 + 1) + " " + (c.getZ() + 8.5)
                    + " run kill @e[type=minecraft:sheep, distance=..8]", op);
            } catch (Exception e) { throw new RuntimeException(e); }
        });

        helper.runAfterDelay(125, () -> {
            // With the gamerule off, no natural mobs appear on the loaded pad across five seconds.
            check(helper, natural.getAsInt() == 0 && deliberate.getAsInt() == 3, "no natural mobs after 100 ticks; wave persists");
            check(helper, !rules.getBoolean(net.minecraft.world.level.GameRules.RULE_DOMOBSPAWNING), "gamerule still off mid-match");
            trackers.handle(new TrackerJackers.Action(null, TrackerJackers.Species.BEE, 0), staff, null);
            check(helper, deliberate.getAsInt() == 0, "wave cleared");
            // Policy off: mirror hg:arena/teardown restoring the saved value.
            try {
                dispatcher.execute("execute if score #mobs hg.sys matches 1 run gamerule doMobSpawning true", op);
                check(helper, rules.getBoolean(net.minecraft.world.level.GameRules.RULE_DOMOBSPAWNING), "teardown mirror restores saved gamerule");
                dispatcher.execute("gamerule doMobSpawning false", op); // leave the fixture world in the policy state
            } catch (Exception e) { throw new RuntimeException(e); }
            helper.succeed();
        });
    }
}
