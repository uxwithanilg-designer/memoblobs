// Web Audio engine for MOMOBLOBS games: the original Track Momo SFX + music loops plus the
// arcade pack (per-game music, funny SFX, character voices). Master / music / SFX buses,
// music ducking under SFX (like the video mix), stereo panning + a small room reverb for a
// wide "surround" feel, seamless loop scheduling, iOS unlock, and optional spoken voice-over.

import { deviceTier, isAndroid, isPhone } from "./perf";
import { fetchAsset, LATER, lowMemory, NEXT, NOW, preloader, type Priority } from "./preload";

export type SfxName =
  | "pop" | "popBig" | "boing" | "hop" | "squish" | "thud" | "lift" | "whoosh" | "whooshShort" | "whooshLong"
  | "swoosh" | "slide" | "clack" | "tick" | "tock" | "drumroll" | "impact" | "tada" | "sparkle" | "confetti"
  | "sadtrombone" | "snicker" | "sting" | "gibberK" | "gibberKShort" | "gibberT" | "hmm" | "rewind"
  | "lightsOff" | "lightsOn";

/** arcade pack sound effects (file: /audio/arcade/sfx_<name>.mp3) */
export type ArcadeSfx =
  | "moss_gun" | "moss_airjump" | "moss_pop" | "moss_heal" | "moss_jump" | "moss_walljump" | "moss_land" | "moss_dash" | "moss_hit" | "moss_kill" | "moss_lamp" | "moss_bomb" | "moss_spring" | "moss_seed" | "moss_cage" | "moss_flag" | "moss_hurt" | "moss_respawn" | "moss_door" | "moss_locked" | "moss_shoot" | "moss_slam" | "moss_crumble" | "moss_boss" | "moss_boss_hit" | "moss_boss_stun" | "moss_boss_down" | "moss_boss_attack" | "moss_gate" | "moss_combo" | "moss_clear" | "moss_next" | "moss_start" | "moss_fail" | "moss_select" | "moss_tap" | "moss_restart" | "moss_whoosh" | "moss_tick" | "moss_amb_birds" | "moss_amb_wind" | "moss_amb_night" | "moss_amb_water"
  | "honk_tap" | "honk_honk" | "honk_honk_bus" | "honk_honk_tiny" | "honk_siren" | "honk_rev" | "honk_bump" | "honk_angry" | "honk_park" | "honk_board" | "honk_full" | "honk_leave" | "honk_coin" | "honk_unlock" | "honk_wake" | "honk_locked" | "honk_nobay" | "honk_jam" | "honk_crash" | "honk_tow" | "honk_heart" | "honk_lot" | "honk_clear" | "honk_next" | "honk_combo" | "honk_vip" | "honk_tick" | "honk_timeup" | "honk_whoosh" | "honk_start" | "honk_fail" | "honk_select" | "honk_restart" | "honk_amb_honk" | "honk_amb_birds" | "honk_amb_night" | "honk_amb_crowd" | "honk_amb_bell"
  | "orbit_tap" | "orbit_dust" | "orbit_gulp" | "orbit_gulp_big" | "orbit_bump" | "orbit_evolve" | "orbit_ring" | "orbit_gate_good" | "orbit_gate_bad" | "orbit_pad" | "orbit_jump" | "orbit_land" | "orbit_smash" | "orbit_crack" | "orbit_comet" | "orbit_power" | "orbit_shield" | "orbit_cgate" | "orbit_drain" | "orbit_pass" | "orbit_fall" | "orbit_fail" | "orbit_guardian" | "orbit_roar" | "orbit_meteor" | "orbit_tower" | "orbit_block" | "orbit_block_fail" | "orbit_clear" | "orbit_next" | "orbit_whoosh" | "orbit_start" | "orbit_select" | "orbit_restart" | "orbit_respawn" | "orbit_bonus" | "orbit_amb_hum" | "orbit_amb_chime" | "orbit_amb_comet" | "orbit_amb_wind" | "orbit_heart" | "orbit_hurt" | "orbit_bumper" | "orbit_speedup" | "orbit_whistle" | "orbit_impact" | "orbit_gust" | "orbit_out"
  | "codefall_tap" | "codefall_select" | "codefall_count" | "codefall_go" | "codefall_pad" | "codefall_oc" | "codefall_oc_ready" | "codefall_draft" | "codefall_bit" | "codefall_scrape" | "codefall_bump" | "codefall_takedown" | "codefall_derez" | "codefall_respawn" | "codefall_block_warn" | "codefall_block_land" | "codefall_smash" | "codefall_laser" | "codefall_gate" | "codefall_tick" | "codefall_delete_warn" | "codefall_delete" | "codefall_overtake" | "codefall_lose_place" | "codefall_jump" | "codefall_land" | "codefall_ring" | "codefall_wave" | "codefall_boss_roar" | "codefall_boss_hit" | "codefall_boss_down" | "codefall_boss_shot" | "codefall_boss_bounce" | "codefall_finish" | "codefall_win" | "codefall_fail" | "codefall_next" | "codefall_whoosh" | "codefall_final" | "codefall_glitch" | "codefall_near" | "codefall_tile" | "codefall_start" | "codefall_amb_data" | "codefall_amb_hum" | "codefall_amb_glitch" | "codefall_amb_wind" | "codefall_heart" | "codefall_hurt" | "codefall_out" | "codefall_turbo" | "codefall_mine" | "codefall_virus"
  | "pulsewing_tap" | "pulsewing_select" | "pulsewing_count" | "pulsewing_go" | "pulsewing_start" | "pulsewing_next" | "pulsewing_whoosh" | "pulsewing_pad" | "pulsewing_arch" | "pulsewing_orb" | "pulsewing_cell" | "pulsewing_boost" | "pulsewing_boost_ready" | "pulsewing_roll" | "pulsewing_perfect" | "pulsewing_slip" | "pulsewing_scrape" | "pulsewing_bump" | "pulsewing_knock" | "pulsewing_crash" | "pulsewing_respawn" | "pulsewing_hurt" | "pulsewing_repair" | "pulsewing_strip" | "pulsewing_slide" | "pulsewing_near" | "pulsewing_jump" | "pulsewing_land" | "pulsewing_geyser" | "pulsewing_rock_warn" | "pulsewing_rock" | "pulsewing_crush" | "pulsewing_laser" | "pulsewing_mine" | "pulsewing_check" | "pulsewing_ko_warn" | "pulsewing_ko" | "pulsewing_lap" | "pulsewing_final" | "pulsewing_overtake" | "pulsewing_lose_place" | "pulsewing_finish" | "pulsewing_win" | "pulsewing_fail" | "pulsewing_titan_roar" | "pulsewing_titan_hit" | "pulsewing_titan_down" | "pulsewing_titan_shot" | "pulsewing_titan_bounce" | "pulsewing_thunder" | "pulsewing_amb_wind" | "pulsewing_amb_rumble" | "pulsewing_amb_hum" | "pulsewing_amb_far"
  | "rustbowl_tap" | "rustbowl_select" | "rustbowl_count" | "rustbowl_go" | "rustbowl_start" | "rustbowl_next" | "rustbowl_whoosh" | "rustbowl_hit_light" | "rustbowl_hit_med" | "rustbowl_hit_heavy" | "rustbowl_tbone" | "rustbowl_wall" | "rustbowl_scrape" | "rustbowl_tyres" | "rustbowl_metal" | "rustbowl_glass" | "rustbowl_part" | "rustbowl_wreck" | "rustbowl_takedown" | "rustbowl_boom" | "rustbowl_boom_big" | "rustbowl_fall" | "rustbowl_splash" | "rustbowl_sizzle" | "rustbowl_pick_repair" | "rustbowl_pick_nitro" | "rustbowl_pick_armor" | "rustbowl_pick_power" | "rustbowl_boost" | "rustbowl_jump" | "rustbowl_land" | "rustbowl_slam" | "rustbowl_skid" | "rustbowl_horn" | "rustbowl_spawn" | "rustbowl_fire" | "rustbowl_crush" | "rustbowl_spikes" | "rustbowl_ball" | "rustbowl_rock_warn" | "rustbowl_rock" | "rustbowl_bomb_tick" | "rustbowl_bomb_you" | "rustbowl_bomb_pass" | "rustbowl_crown_take" | "rustbowl_crown_lost" | "rustbowl_zone" | "rustbowl_ring_fire" | "rustbowl_lap" | "rustbowl_finish" | "rustbowl_win" | "rustbowl_fail" | "rustbowl_low_hp" | "rustbowl_boss_roar" | "rustbowl_boss_aim" | "rustbowl_boss_charge" | "rustbowl_boss_stun" | "rustbowl_boss_hit" | "rustbowl_boss_down" | "rustbowl_crowd_cheer" | "rustbowl_crowd_ooh" | "rustbowl_crowd_amb" | "rustbowl_amb_wind" | "rustbowl_thunder"
  | "gloam_tap" | "gloam_select" | "gloam_buy" | "gloam_start" | "gloam_next" | "gloam_count" | "gloam_step_wood" | "gloam_step_stone" | "gloam_step_soft" | "gloam_door_open" | "gloam_door_close" | "gloam_door_bang" | "gloam_door_locked" | "gloam_unlock" | "gloam_sealed" | "gloam_key" | "gloam_note" | "gloam_fuse" | "gloam_fuse_in" | "gloam_power" | "gloam_candle" | "gloam_mask" | "gloam_mask_in" | "gloam_musicbox" | "gloam_battery" | "gloam_heart" | "gloam_shard" | "gloam_search" | "gloam_found" | "gloam_empty" | "gloam_hide" | "gloam_unhide" | "gloam_seen" | "gloam_heard" | "gloam_lost" | "gloam_glimpse" | "gloam_growl" | "gloam_shriek" | "gloam_whisper" | "gloam_doll_clack" | "gloam_doll_giggle" | "gloam_crawler_skitter" | "gloam_crawler_shriek" | "gloam_caught" | "gloam_sting" | "gloam_lights_out" | "gloam_lights_on" | "gloam_thunder" | "gloam_clock" | "gloam_drip" | "gloam_creak" | "gloam_dawn" | "gloam_escape" | "gloam_win" | "gloam_fail" | "gloam_code_ok" | "gloam_code_bad" | "gloam_keypad" | "gloam_sense" | "gloam_tired" | "gloam_battery_low" | "gloam_light_on" | "gloam_light_off" | "gloam_seal_open" | "gloam_boss" | "gloam_wake"
  | "keep_tap" | "keep_select" | "keep_buy" | "keep_start" | "keep_next" | "keep_count" | "keep_step_wood" | "keep_step_stone" | "keep_step_soft" | "keep_door_open" | "keep_door_close" | "keep_door_bang" | "keep_door_locked" | "keep_unlock" | "keep_sealed" | "keep_key" | "keep_note" | "keep_fuse" | "keep_fuse_in" | "keep_power" | "keep_candle" | "keep_mask" | "keep_mask_in" | "keep_musicbox" | "keep_battery" | "keep_heart" | "keep_shard" | "keep_search" | "keep_found" | "keep_empty" | "keep_hide" | "keep_unhide" | "keep_seen" | "keep_heard" | "keep_lost" | "keep_glimpse" | "keep_growl" | "keep_shriek" | "keep_whisper" | "keep_armor_clank" | "keep_armor_creak" | "keep_gnaw_skitter" | "keep_gnaw_shriek" | "keep_caught" | "keep_sting" | "keep_lights_out" | "keep_lights_on" | "keep_thunder" | "keep_chains" | "keep_drip" | "keep_creak" | "keep_dawn" | "keep_escape" | "keep_win" | "keep_fail" | "keep_code_ok" | "keep_code_bad" | "keep_keypad" | "keep_sense" | "keep_tired" | "keep_battery_low" | "keep_light_on" | "keep_light_off" | "keep_seal_open" | "keep_boss" | "keep_wake" | "keep_spike_warn" | "keep_spike_up" | "keep_blade_whoosh" | "keep_plate_click" | "keep_dart" | "keep_gate_rattle" | "keep_gate_slam" | "keep_gate_rise" | "keep_hurt" | "keep_flare" | "keep_flare_scare"
  | "hush_tap" | "hush_select" | "hush_buy" | "hush_start" | "hush_next" | "hush_step" | "hush_step_wet" | "hush_jump" | "hush_land" | "hush_land_wet" | "hush_splash" | "hush_splash_big" | "hush_swim" | "hush_climb" | "hush_pearl" | "hush_boost" | "hush_flare" | "hush_glow" | "hush_leap" | "hush_check" | "hush_valve" | "hush_valve_turn" | "hush_gate" | "hush_sink" | "hush_crack" | "hush_break" | "hush_rise" | "hush_growl" | "hush_peek" | "hush_hear" | "hush_hunt" | "hush_warn" | "hush_lunge" | "hush_caught" | "hush_respawn" | "hush_flee" | "hush_dark" | "hush_flicker" | "hush_slam_warn" | "hush_slam" | "hush_echo" | "hush_dash" | "hush_grab" | "hush_miss" | "hush_catch" | "hush_escape" | "hush_tip" | "hush_exit" | "hush_win" | "hush_fail" | "hush_boss" | "hush_drip" | "hush_whoosh" | "hush_heartbeat" | "hush_last_breath" | "hush_wake" | "hush_board"
  | "flare_tap" | "flare_select" | "flare_buy" | "flare_start" | "flare_next" | "flare_count" | "flare_shot_ranger" | "flare_shot_striker" | "flare_shot_hornet" | "flare_shot_thunder" | "flare_shot_longshot" | "flare_shot_brute" | "flare_shot_cannon" | "flare_shot_sunspark" | "flare_reload" | "flare_empty" | "flare_swap" | "flare_hit" | "flare_head" | "flare_hurt" | "flare_ko" | "flare_ko_far" | "flare_down" | "flare_spawn" | "flare_multi" | "flare_streak" | "flare_whiz" | "flare_step" | "flare_jump" | "flare_land" | "flare_pad" | "flare_throw" | "flare_jar" | "flare_orb" | "flare_star" | "flare_hatchet" | "flare_slam" | "flare_dash" | "flare_grapple" | "flare_blink" | "flare_card" | "flare_flip" | "flare_zone_tick" | "flare_zone_take" | "flare_zone_lost" | "flare_relic" | "flare_bank" | "flare_cart" | "flare_checkpoint" | "flare_rung" | "flare_lead" | "flare_behind" | "flare_warn" | "flare_laser" | "flare_stomp" | "flare_rocket" | "flare_boss_hit" | "flare_boss_phase" | "flare_boss_down" | "flare_boss" | "flare_overtime" | "flare_win" | "flare_fail" | "flare_whoosh" | "flare_wind" | "flare_birds"
  | "bound_tap" | "bound_select" | "bound_buy" | "bound_start" | "bound_next" | "bound_jump" | "bound_land" | "bound_land_hard" | "bound_bounce" | "bound_coin" | "bound_star" | "bound_heart" | "bound_lantern" | "bound_crate" | "bound_check" | "bound_fall" | "bound_lava" | "bound_hurt" | "bound_respawn" | "bound_crumble" | "bound_spin" | "bound_build" | "bound_noblocks" | "bound_bonk" | "bound_hit" | "bound_ko" | "bound_gloom" | "bound_shove" | "bound_beacon" | "bound_beacon_down" | "bound_core_hit" | "bound_core_lost" | "bound_wave" | "bound_wave_clear" | "bound_windup" | "bound_slam" | "bound_toss" | "bound_boulder" | "bound_switch" | "bound_switch_lit" | "bound_boss_down" | "bound_finish" | "bound_rival_finish" | "bound_need" | "bound_portal" | "bound_lava_near" | "bound_goal" | "bound_win" | "bound_fail" | "bound_boss" | "bound_whoosh" | "bound_wind" | "bound_chirp"
  | "hum_tap" | "hum_select" | "hum_buy" | "hum_start" | "hum_next" | "hum_count" | "hum_step_wood" | "hum_step_stone" | "hum_step_soft" | "hum_door_open" | "hum_door_close" | "hum_door_bang" | "hum_door_locked" | "hum_unlock" | "hum_sealed" | "hum_key" | "hum_note" | "hum_fuse" | "hum_fuse_in" | "hum_power" | "hum_candle" | "hum_mask" | "hum_mask_in" | "hum_musicbox" | "hum_battery" | "hum_heart" | "hum_shard" | "hum_search" | "hum_found" | "hum_empty" | "hum_hide" | "hum_unhide" | "hum_seen" | "hum_heard" | "hum_lost" | "hum_glimpse" | "hum_growl" | "hum_shriek" | "hum_whisper" | "hum_doll_clack" | "hum_doll_giggle" | "hum_crawler_skitter" | "hum_crawler_shriek" | "hum_caught" | "hum_sting" | "hum_lights_out" | "hum_lights_on" | "hum_thunder" | "hum_clock" | "hum_drip" | "hum_creak" | "hum_dawn" | "hum_escape" | "hum_win" | "hum_fail" | "hum_code_ok" | "hum_code_bad" | "hum_keypad" | "hum_sense" | "hum_tired" | "hum_battery_low" | "hum_light_on" | "hum_light_off" | "hum_seal_open" | "hum_boss" | "hum_wake"
  | "hollow_tap" | "hollow_select" | "hollow_buy" | "hollow_start" | "hollow_next" | "hollow_count" | "hollow_step_wood" | "hollow_step_stone" | "hollow_step_soft" | "hollow_door_open" | "hollow_door_close" | "hollow_door_bang" | "hollow_door_locked" | "hollow_unlock" | "hollow_sealed" | "hollow_key" | "hollow_note" | "hollow_fuse" | "hollow_fuse_in" | "hollow_power" | "hollow_candle" | "hollow_mask" | "hollow_mask_in" | "hollow_musicbox" | "hollow_battery" | "hollow_heart" | "hollow_shard" | "hollow_search" | "hollow_found" | "hollow_empty" | "hollow_hide" | "hollow_unhide" | "hollow_seen" | "hollow_heard" | "hollow_lost" | "hollow_glimpse" | "hollow_growl" | "hollow_shriek" | "hollow_whisper" | "hollow_doll_clack" | "hollow_doll_giggle" | "hollow_crawler_skitter" | "hollow_crawler_shriek" | "hollow_caught" | "hollow_sting" | "hollow_lights_out" | "hollow_lights_on" | "hollow_thunder" | "hollow_clock" | "hollow_drip" | "hollow_creak" | "hollow_dawn" | "hollow_escape" | "hollow_win" | "hollow_fail" | "hollow_code_ok" | "hollow_code_bad" | "hollow_keypad" | "hollow_sense" | "hollow_tired" | "hollow_battery_low" | "hollow_light_on" | "hollow_light_off" | "hollow_seal_open" | "hollow_boss" | "hollow_wake" | "hollow_flash" | "hollow_flash_ready" | "hollow_stun" | "hollow_photo" | "hollow_lift_ding" | "hollow_lift_doors"
  | "lantern_tap" | "lantern_select" | "lantern_buy" | "lantern_start" | "lantern_next" | "lantern_step_soft" | "lantern_step_hard" | "lantern_step_water" | "lantern_step_metal" | "lantern_glimmer" | "lantern_keycard" | "lantern_door_open" | "lantern_door_locked" | "lantern_fuse" | "lantern_fuse_in" | "lantern_power_on" | "lantern_breaker" | "lantern_breaker_tick" | "lantern_beacon" | "lantern_radio_ping" | "lantern_battery" | "lantern_heart" | "lantern_flare_pick" | "lantern_flare" | "lantern_token" | "lantern_hide" | "lantern_unhide" | "lantern_lift_open" | "lantern_lift_ding" | "lantern_lift_close" | "lantern_escape" | "lantern_win" | "lantern_fail" | "lantern_hurt" | "lantern_caught" | "lantern_sting" | "lantern_seen" | "lantern_heard" | "lantern_lost" | "lantern_glimpse" | "lantern_hummer_buzz" | "lantern_grinner_giggle" | "lantern_skitter_click" | "lantern_mimic_bite" | "lantern_drifter_moan" | "lantern_echo_step" | "lantern_watcher_alarm" | "lantern_howler_howl" | "lantern_howler_pant" | "lantern_warden_charge" | "lantern_warden_slam" | "lantern_boss" | "lantern_shift_warn" | "lantern_shift" | "lantern_train_horn" | "lantern_train_pass" | "lantern_steam_hiss" | "lantern_spark_zap" | "lantern_splash" | "lantern_slip" | "lantern_tired" | "lantern_battery_low" | "lantern_battery_dead" | "lantern_journal" | "lantern_reveal" | "lantern_wake" | "lantern_melt" | "lantern_safe" | "lantern_hold_done"
  | "skydart_tap" | "skydart_select" | "skydart_buy" | "skydart_count" | "skydart_go" | "skydart_start" | "skydart_next" | "skydart_whoosh" | "skydart_climb" | "skydart_glint" | "skydart_clock" | "skydart_gust" | "skydart_heart" | "skydart_ring" | "skydart_ring_miss" | "skydart_streak" | "skydart_gate" | "skydart_gate_miss" | "skydart_near" | "skydart_boost" | "skydart_wind_in" | "skydart_draft" | "skydart_stall" | "skydart_scrape" | "skydart_bounce" | "skydart_crash" | "skydart_crumple" | "skydart_rock_fall" | "skydart_rock" | "skydart_geyser" | "skydart_lava" | "skydart_spores" | "skydart_bolt_warn" | "skydart_bolt" | "skydart_birds" | "skydart_storm" | "skydart_storm_near" | "skydart_dragon_roar" | "skydart_fire" | "skydart_rune" | "skydart_rune_hit" | "skydart_rune_miss" | "skydart_dragon_down" | "skydart_place_up" | "skydart_place_down" | "skydart_low_time" | "skydart_low_heart" | "skydart_finish" | "skydart_win" | "skydart_fail" | "skydart_amb_wind" | "skydart_amb_birds" | "skydart_amb_water" | "skydart_thunder"
  | "reef_chomp" | "reef_chomp_big" | "reef_gulp" | "reef_levelup" | "reef_hurt" | "reef_die" | "reef_respawn" | "reef_pearl" | "reef_clam" | "reef_chest" | "reef_coin" | "reef_ring" | "reef_reset" | "reef_baby" | "reef_deliver" | "reef_wave" | "reef_dash" | "reef_puff" | "reef_ink" | "reef_zap" | "reef_lure" | "reef_shell" | "reef_sonar" | "reef_charge" | "reef_whirl" | "reef_golden" | "reef_freeze" | "reef_frenzy" | "reef_boss" | "reef_boss_aim" | "reef_boss_charge" | "reef_boss_stun" | "reef_boss_hit" | "reef_boss_down" | "reef_sting" | "reef_boom" | "reef_hook" | "reef_warn" | "reef_clear" | "reef_next" | "reef_select" | "reef_tap" | "reef_restart" | "reef_whoosh" | "reef_combo"
  | "burrow_eat" | "burrow_eat_big" | "burrow_gem" | "burrow_coin" | "burrow_elixir" | "burrow_dig" | "burrow_breach" | "burrow_breach_big" | "burrow_dive" | "burrow_snatch" | "burrow_kill" | "burrow_die" | "burrow_respawn" | "burrow_clear" | "burrow_next" | "burrow_boss" | "burrow_boss_hit" | "burrow_boss_down" | "burrow_chest" | "burrow_baby" | "burrow_deliver" | "burrow_beacon" | "burrow_reset" | "burrow_crown" | "burrow_warn" | "burrow_rumble" | "burrow_rockfall" | "burrow_tap" | "burrow_select" | "burrow_restart" | "burrow_whoosh" | "burrow_bonk" | "burrow_boost"
  | "coil_eat" | "coil_eat_big" | "coil_golden" | "coil_coin" | "coil_heart" | "coil_power" | "coil_boost" | "coil_takedown" | "coil_pop" | "coil_crash" | "coil_respawn" | "coil_clear" | "coil_next" | "coil_boss" | "coil_boss_hit" | "coil_boss_down" | "coil_fork_warn" | "coil_fork_stab" | "coil_zone" | "coil_plate" | "coil_plate_move" | "coil_sneeze" | "coil_pad" | "coil_grill" | "coil_shield_hit" | "coil_warn" | "coil_tap" | "coil_select" | "coil_restart" | "coil_whoosh" | "coil_countdown" | "coil_go" | "coil_timeup" | "coil_unlock" | "coil_rise" | "coil_impact" | "coil_grow"
  | "saga_eat" | "saga_eat_big" | "saga_gem" | "saga_coin" | "saga_power" | "saga_boost" | "saga_kill" | "saga_die" | "saga_respawn" | "saga_clear" | "saga_next" | "saga_boss" | "saga_boss_hit" | "saga_boss_down" | "saga_ring" | "saga_baby" | "saga_deliver" | "saga_lasso" | "saga_meteor_warn" | "saga_meteor" | "saga_warn" | "saga_tap" | "saga_select" | "saga_crown" | "saga_restart" | "saga_whoosh"
  | "bubble" | "bubbles" | "splash" | "gulp" | "slap" | "ding" | "chime" | "bwomp" | "squelch" | "splat" | "wobble"
  | "honk" | "kazoo" | "slideUp" | "slideDown" | "whistle" | "scratch" | "chalk" | "bell" | "page" | "snore" | "zap"
  | "ufo" | "teleport" | "blink" | "tink" | "shutter" | "heartbeat" | "coin" | "blip" | "levelup" | "perfect" | "fail"
  | "whooshIn" | "whooshOut" | "scramble" | "poof" | "drip" | "tickHi" | "go" | "applause" | "ooh" | "aww" | "giggle"
  | "doorOpen" | "doorClose" | "register" | "plop" | "croak" | "tweet" | "sparks" | "robodance" | "cork" | "stone" | "sink" | "topple" | "nomnom"
  | "bonk" | "squeak" | "rocket" | "crunch" | "slosh" | "click" | "twinkle" | "sizzle" | "gong" | "curtain" | "creak" | "clunk" | "buzz" | "cheer"
  // racing pack (scripts/gen_racing_audio.py)
  | "race_screech" | "race_screechLong" | "race_blowoff" | "race_shift" | "race_backfire" | "race_crackle" | "race_crash"
  | "race_crunch" | "race_scrape" | "race_nitro" | "race_shockwave" | "race_beep" | "race_beepGo" | "race_go" | "race_crowd"
  | "race_airhorn" | "race_finish" | "race_checkpoint" | "race_coin" | "race_nearMiss" | "race_explosion" | "race_horn"
  | "race_land" | "race_jump" | "race_pickup" | "race_shield" | "race_magnet" | "race_lap" | "race_finalLap" | "race_win"
  | "race_lose" | "race_fire" | "race_eliminated" | "race_perfect" | "race_takedown"
  // Highway Heat pack
  | "race_siren" | "race_yelp" | "race_radio"
  // Moto Rush GP pack
  | "race_rev"
  // Momo Boing! pack (scripts/gen_boing_audio.py): bounce-note voices + the Perfect Boing sparkle
  | "boing_marimba" | "boing_musicbox" | "boing_bells" | "boing_perfect"
  | "boing_toypiano" | "boing_steel" | "boing_celesta" | "boing_kalimba" | "boing_xylo" | "boing_synth" | "boing_horn"
  // Momo Dash! pack (scripts/gen_dash_audio.py): the coin-melody chime + runner effects
  | "dash_chime" | "dash_coin" | "dash_jump" | "dash_land" | "dash_swipe" | "dash_squish" | "dash_trick" | "dash_melody" | "dash_power" | "dash_wobble"
  | "dash_crash" | "dash_count" | "dash_go" | "dash_pad" | "dash_fever" | "dash_horn" | "dash_catch"
  // Kiko's Jungle Quest pack (scripts/gen_kiko_audio.py): the banana-melody marimba + jungle effects and ambience
  | "kiko_banana" | "kiko_coin" | "kiko_fruit" | "kiko_jump" | "kiko_land" | "kiko_swipe" | "kiko_slide" | "kiko_bounce" | "kiko_vine" | "kiko_heart"
  | "kiko_hurt" | "kiko_splash" | "kiko_flag" | "kiko_trick" | "kiko_melody" | "kiko_power" | "kiko_rush" | "kiko_salad" | "kiko_yuck"
  | "kiko_slip" | "kiko_monkey" | "kiko_bird1" | "kiko_bird2" | "kiko_bird3" | "kiko_croc" | "kiko_count" | "kiko_go" | "kiko_gold"
  | "kiko_faint" | "kiko_caught" | "kiko_raft" | "kiko_coco" | "kiko_maxup"
  | "kiko_ride" | "kiko_web" | "kiko_mud" | "kiko_wind" | "kiko_thunder" | "kiko_geyser" | "kiko_zip" | "kiko_roar" | "kiko_throw" | "kiko_stomp" | "kiko_ice" | "kiko_lava"
  // Sudoku Ninefold pack (scripts/gen_sudoku_audio.py)
  | "sudoku_select" | "sudoku_place" | "sudoku_note" | "sudoku_erase" | "sudoku_wrong" | "sudoku_unit" | "sudoku_solve"
  | "sudoku_hint" | "sudoku_undo" | "sudoku_heart" | "sudoku_star" | "sudoku_open" | "sudoku_tick" | "sudoku_streak"
  // Trailfold pack (scripts/gen_trail_audio.py)
  | "trail_step" | "trail_stop" | "trail_back" | "trail_bump" | "trail_solve" | "trail_hint" | "trail_undo" | "trail_reset"
  | "trail_select" | "trail_star" | "trail_open" | "trail_streak"
  // Quiltfold pack (scripts/gen_quilt_audio.py)
  | "quilt_lay" | "quilt_good" | "quilt_lift" | "quilt_bump" | "quilt_solve" | "quilt_hint" | "quilt_undo" | "quilt_reset"
  | "quilt_select" | "quilt_star" | "quilt_open" | "quilt_streak"
  // Glowfold pack (scripts/gen_glow_audio.py)
  | "glow_ember" | "glow_frost" | "glow_bloom" | "glow_clear" | "glow_bad" | "glow_line" | "glow_solve" | "glow_hint" | "glow_undo"
  | "glow_reset" | "glow_star" | "glow_open" | "glow_streak"
  // Crownfold pack (scripts/gen_crown_audio.py)
  | "crown_crown" | "crown_mark" | "crown_clear" | "crown_bad" | "crown_court" | "crown_solve" | "crown_hint" | "crown_undo"
  | "crown_reset" | "crown_star" | "crown_open" | "crown_streak"
  // Blocktide pack (scripts/gen_tide_audio.py)
  | "tide_pick" | "tide_place" | "tide_back" | "tide_clear1" | "tide_clear2" | "tide_clear3" | "tide_combo" | "tide_pearl"
  | "tide_allclear" | "tide_deal" | "tide_undo" | "tide_swap" | "tide_over" | "tide_win" | "tide_open" | "tide_power"
  // Moonvial pack (scripts/gen_vial_audio.py)
  | "vial_select" | "vial_flow" | "vial_fill" | "vial_nope" | "vial_cork" | "vial_reveal" | "vial_deliver" | "vial_clear" | "vial_star"
  | "vial_constellation" | "vial_undo" | "vial_extra" | "vial_restart" | "vial_stuck" | "vial_open"
  // Treatrio pack (scripts/gen_treat_audio.py)
  | "treat_pick" | "treat_drop" | "treat_nope" | "treat_pop" | "treat_combo" | "treat_slide" | "treat_unwrap" | "treat_ice" | "treat_unlock"
  | "treat_undo" | "treat_hint" | "treat_shuffle" | "treat_tick" | "treat_clear" | "treat_star" | "treat_shop" | "treat_timeup" | "treat_open"
  // Sproutpop pack (scripts/gen_sprout_audio.py)
  | "sprout_shoot" | "sprout_bounce" | "sprout_stick" | "sprout_pop" | "sprout_blast" | "sprout_thaw" | "sprout_fall" | "sprout_sprout" | "sprout_firework"
  | "sprout_swap" | "sprout_load" | "sprout_stone" | "sprout_combo" | "sprout_clear" | "sprout_star" | "sprout_garden" | "sprout_lose" | "sprout_booster" | "sprout_open"
  // Bubble Relics pack (scripts/gen_relic_audio.py)
  | "relic_shoot" | "relic_bounce" | "relic_stick" | "relic_pop" | "relic_blast" | "relic_thaw" | "relic_fall" | "relic_relic" | "relic_firework" | "relic_swap"
  | "relic_load" | "relic_stone" | "relic_crumble" | "relic_combo" | "relic_clear" | "relic_star" | "relic_chamber" | "relic_lose" | "relic_booster" | "relic_open"
  // Bubble Breeze pack (scripts/gen_breeze_audio.py)
  | "breeze_shoot" | "breeze_bounce" | "breeze_stick" | "breeze_pop" | "breeze_blast" | "breeze_thaw" | "breeze_fall" | "breeze_crown" | "breeze_firework" | "breeze_swap"
  | "breeze_load" | "breeze_stone" | "breeze_crumble" | "breeze_combo" | "breeze_clear" | "breeze_star" | "breeze_world" | "breeze_lose" | "breeze_booster" | "breeze_open"
  // Picnic Pairs pack (scripts/gen_picnic_audio.py)
  | "picnic_pick" | "picnic_match" | "picnic_combo" | "picnic_nope" | "picnic_slide" | "picnic_shuffle" | "picnic_hint" | "picnic_tick" | "picnic_clear"
  | "picnic_star" | "picnic_spot" | "picnic_timeup" | "picnic_open" | "picnic_confetti"
  // Jade Slide pack (scripts/gen_jade_audio.py)
  | "jade_pick" | "jade_match" | "jade_combo" | "jade_nope" | "jade_slide" | "jade_shuffle" | "jade_hint" | "jade_undo" | "jade_clear"
  | "jade_star" | "jade_house" | "jade_stuck" | "jade_open" | "jade_confetti"
  // Merge Nova pack (scripts/gen_nova_audio.py)
  | "nova_aim" | "nova_drop" | "nova_land" | "nova_merge" | "nova_combo" | "nova_crack" | "nova_smash" | "nova_thaw" | "nova_hammer"
  | "nova_swap" | "nova_undo" | "nova_clear" | "nova_star" | "nova_galaxy" | "nova_lose" | "nova_open"
  // Marble Merge 2048 pack (scripts/gen_marble_audio.py)
  | "marble_aim" | "marble_drop" | "marble_tap" | "marble_merge" | "marble_combo" | "marble_crack" | "marble_smash" | "marble_thaw" | "marble_hammer"
  | "marble_swap" | "marble_undo" | "marble_clear" | "marble_star" | "marble_room" | "marble_lose" | "marble_open"
  // Peak Rover (scripts/gen_rover_audio.py)
  | "rover_beep" | "rover_bigAir" | "rover_birdA" | "rover_birdB"
  | "rover_bump" | "rover_buy" | "rover_checkpoint" | "rover_coin" | "rover_coinBig" | "rover_crash" | "rover_crow"
  | "rover_drip" | "rover_feather" | "rover_finish" | "rover_flip" | "rover_frog" | "rover_fuel" | "rover_gameOver"
  | "rover_gem" | "rover_go" | "rover_gull" | "rover_gust" | "rover_hawk" | "rover_heart" | "rover_horn"
  | "rover_land" | "rover_landHard" | "rover_lifeLost" | "rover_loon" | "rover_lowFuel" | "rover_magnet"
  | "rover_open" | "rover_owl" | "rover_power" | "rover_radio" | "rover_rumble" | "rover_shield" | "rover_shieldPop"
  | "rover_siren" | "rover_sputter" | "rover_tap" | "rover_turbo" | "rover_upgrade" | "rover_whoosh"
  | "rover_worldClear"
  // Tumble Truck (scripts/gen_haul_audio.py)
  | "haul_coin" | "haul_coinBig" | "haul_gem" | "haul_fuel" | "haul_heart" | "haul_power" | "haul_nitro" | "haul_net" | "haul_bubble"
  | "haul_magnet" | "haul_land" | "haul_landHard" | "haul_bump" | "haul_crash" | "haul_checkpoint" | "haul_deliver" | "haul_star"
  | "haul_go" | "haul_beep" | "haul_thud" | "haul_lost" | "haul_glass" | "haul_crack" | "haul_splash" | "haul_mud" | "haul_creak"
  | "haul_horn" | "haul_lowFuel" | "haul_sputter" | "haul_lifeLost" | "haul_fail" | "haul_worldClear" | "haul_tap" | "haul_open"
  | "haul_upgrade" | "haul_buy" | "haul_whoosh" | "haul_flap" | "haul_rustle"
  | "haul_birdA" | "haul_birdB" | "haul_owl" | "haul_frog" | "haul_cricket" | "haul_gust" | "haul_stream" | "haul_bees" | "haul_hen"
  | "haul_sheep" | "haul_hawk" | "haul_chime" | "haul_bell" | "haul_saw" | "haul_lava" | "haul_radio" | "haul_crow" | "haul_duck"
  // Cube Clash (scripts/gen_clash_audio.py)
  | "clash_shoot" | "clash_boom" | "clash_hit" | "clash_hitBlock" | "clash_knock" | "clash_place" | "clash_breakSoft" | "clash_breakWood" | "clash_breakStone"
  | "clash_breakGlass" | "clash_breakCube" | "clash_crumble" | "clash_collapse" | "clash_jet" | "clash_jetEmpty" | "clash_jump" | "clash_land" | "clash_fall"
  | "clash_elim" | "clash_out" | "clash_respawn" | "clash_crystalHit" | "clash_crystalBreak" | "clash_crystalWarn" | "clash_zGrowl" | "clash_zHop" | "clash_zWisp"
  | "clash_zDie" | "clash_orb" | "clash_titanRoar" | "clash_titanSlam" | "clash_pad" | "clash_checkpoint" | "clash_finish" | "clash_target" | "clash_bridge"
  | "clash_coin" | "clash_gem" | "clash_oil" | "clash_heart" | "clash_health" | "clash_power" | "clash_cubes" | "clash_shield" | "clash_shieldPop" | "clash_go"
  | "clash_clear" | "clash_worldClear" | "clash_stageStart" | "clash_wave" | "clash_beep" | "clash_tap" | "clash_open" | "clash_buy" | "clash_upgrade" | "clash_whoosh"
  | "clash_birdA" | "clash_birdB" | "clash_wind" | "clash_gull" | "clash_owl" | "clash_crickets" | "clash_lava" | "clash_chimes" | "clash_frog" | "clash_beeps"
  | "clash_bells" | "clash_crow" | "clash_bubbles"
  // Blockfire Raiders (scripts/gen_raid_audio.py)
  | "raid_rifle" | "raid_smg" | "raid_minigun" | "raid_spin" | "raid_plasma" | "raid_sniper" | "raid_flamer" | "raid_shotgun" | "raid_rocket"
  | "raid_arc" | "raid_rail" | "raid_dry" | "raid_reload" | "raid_reloadDone" | "raid_swap" | "raid_hit" | "raid_crit" | "raid_chip"
  | "raid_breakSoft" | "raid_breakWood" | "raid_breakStone" | "raid_breakGlass" | "raid_breakMetal" | "raid_boom" | "raid_boomBig" | "raid_collapse" | "raid_crumble"
  | "raid_throw" | "raid_fuse" | "raid_dash" | "raid_shieldUp" | "raid_shieldHit" | "raid_shieldDown" | "raid_turret" | "raid_turretFire" | "raid_mark"
  | "raid_nova" | "raid_groan" | "raid_rattle" | "raid_bow" | "raid_slimeHop" | "raid_slimeSplit" | "raid_hiss" | "raid_leap" | "raid_boomcapFuse"
  | "raid_hexCast" | "raid_hexOrb" | "raid_roar" | "raid_charge" | "raid_flap" | "raid_wail" | "raid_stomp" | "raid_crabSnap" | "raid_enemyDie"
  | "raid_enemyDieBig" | "raid_spawn" | "raid_eliteRoar" | "raid_bossRoar" | "raid_bossDie" | "raid_nestHit" | "raid_nestDie" | "raid_gateOpen" | "raid_coreHit"
  | "raid_coreCharge" | "raid_coreDone" | "raid_cageOpen" | "raid_thanks" | "raid_cell" | "raid_ringTick" | "raid_ringCapture" | "raid_riftPulse" | "raid_riftSeal"
  | "raid_waveStart" | "raid_zoneClear" | "raid_card" | "raid_coin" | "raid_gem" | "raid_ammo" | "raid_grenade" | "raid_health" | "raid_crate"
  | "raid_power" | "raid_hurt" | "raid_down" | "raid_revive" | "raid_jump" | "raid_land" | "raid_go" | "raid_stageStart" | "raid_clear"
  | "raid_worldClear" | "raid_whoosh" | "raid_tap" | "raid_open" | "raid_buy" | "raid_upgrade" | "raid_supply" | "raid_warn" | "raid_birdA"
  | "raid_birdB" | "raid_wind" | "raid_gull" | "raid_owl" | "raid_crickets" | "raid_lava" | "raid_bubbles" | "raid_drip" | "raid_chimes"
  | "raid_frog" | "raid_gears" | "raid_beeps" | "raid_crow" | "raid_drums" | "raid_waves"
  // Getaway Gunner (scripts/gen_getaway_audio.py)
  | "getaway_scatter" | "getaway_cannon" | "getaway_carbine" | "getaway_autoshot" | "getaway_repeater" | "getaway_lance" | "getaway_rotary" | "getaway_inferno" | "getaway_thunder" | "getaway_laser" | "getaway_mortar" | "getaway_gatling" | "getaway_doom" | "getaway_equip" | "getaway_heart"
  | "getaway_rifle" | "getaway_smg" | "getaway_hmg" | "getaway_launcher" | "getaway_marksman" | "getaway_tesla" | "getaway_rocket" | "getaway_minigun" | "getaway_rail"
  | "getaway_flak" | "getaway_spin" | "getaway_dry" | "getaway_reload" | "getaway_reloadDone" | "getaway_swap" | "getaway_pistol" | "getaway_enemyMg" | "getaway_throw"
  | "getaway_hitMetal" | "getaway_hitGlass" | "getaway_hitBody" | "getaway_crit" | "getaway_ping" | "getaway_tirePop" | "getaway_panelOff" | "getaway_plateOff" | "getaway_boom"
  | "getaway_boomBig" | "getaway_boomHuge" | "getaway_debris" | "getaway_whoosh" | "getaway_crackle" | "getaway_bike" | "getaway_car" | "getaway_rev" | "getaway_horn"
  | "getaway_skid" | "getaway_crash" | "getaway_rotor" | "getaway_drone" | "getaway_flame" | "getaway_yell" | "getaway_laugh" | "getaway_scream" | "getaway_bossHorn"
  | "getaway_warn" | "getaway_incoming" | "getaway_bombFall" | "getaway_hurt" | "getaway_hurtBig" | "getaway_shieldHit" | "getaway_repair" | "getaway_coin" | "getaway_crate"
  | "getaway_power" | "getaway_nitro" | "getaway_oil" | "getaway_airstrike" | "getaway_focus" | "getaway_emp" | "getaway_droneUp" | "getaway_freed" | "getaway_lockBreak"
  | "getaway_go" | "getaway_stageStart" | "getaway_checkpoint" | "getaway_sectionStart" | "getaway_clear" | "getaway_worldClear" | "getaway_wrecked" | "getaway_tap" | "getaway_open"
  | "getaway_buy" | "getaway_upgrade" | "getaway_combo" | "getaway_wind" | "getaway_birdA" | "getaway_birdB" | "getaway_crow" | "getaway_gull" | "getaway_waves"
  | "getaway_frog" | "getaway_crickets" | "getaway_owl" | "getaway_siren" | "getaway_lava" | "getaway_clank" | "getaway_chimes" | "getaway_drums" | "getaway_howl"
  | "getaway_insects" | "getaway_hum"
  // Treasure Smash (scripts/gen_trove_audio.py)
  | "trove_swing" | "trove_smashSoft" | "trove_smashWood" | "trove_smashStone" | "trove_clang" | "trove_chip" | "trove_pistol" | "trove_smg" | "trove_shotgun"
  | "trove_rocket" | "trove_laser" | "trove_dry" | "trove_reload" | "trove_breakSoft" | "trove_breakWood" | "trove_breakStone" | "trove_breakMetal" | "trove_breakGlass"
  | "trove_breakPot" | "trove_boom" | "trove_boomBig" | "trove_collapse" | "trove_crumble" | "trove_fuse" | "trove_throw" | "trove_gold" | "trove_diamond"
  | "trove_reveal" | "trove_map" | "trove_glint" | "trove_scan" | "trove_scanHit" | "trove_beep" | "trove_chestLocked" | "trove_chestOpen" | "trove_allFound"
  | "trove_vault" | "trove_coin" | "trove_ammo" | "trove_bomb" | "trove_health" | "trove_power" | "trove_shield" | "trove_shieldPop" | "trove_scuttle"
  | "trove_flap" | "trove_rattle" | "trove_mimicBite" | "trove_mimicWake" | "trove_crabSnap" | "trove_stomp" | "trove_growl" | "trove_enemyDie" | "trove_enemyDieBig"
  | "trove_hit" | "trove_roar" | "trove_urnBreak" | "trove_urnSpawn" | "trove_hurt" | "trove_down" | "trove_jump" | "trove_land" | "trove_go"
  | "trove_stageStart" | "trove_clear" | "trove_worldClear" | "trove_whoosh" | "trove_tap" | "trove_open" | "trove_buy" | "trove_upgrade" | "trove_supply"
  | "trove_warn" | "trove_birdA" | "trove_birdB" | "trove_wind" | "trove_gull" | "trove_owl" | "trove_crickets" | "trove_lava" | "trove_bubbles"
  | "trove_drip" | "trove_chimes" | "trove_frog" | "trove_gears" | "trove_beeps" | "trove_crow" | "trove_drums" | "trove_waves"
  // Obby Bike Blaster (scripts/gen_pedal_audio.py)
  | "pedal_tick" | "pedal_roll" | "pedal_jump" | "pedal_land" | "pedal_landHard" | "pedal_bell" | "pedal_bounce"
  | "pedal_boost" | "pedal_coin" | "pedal_gem" | "pedal_oil" | "pedal_heart" | "pedal_power" | "pedal_shield"
  | "pedal_shieldPop" | "pedal_wings" | "pedal_checkpoint" | "pedal_sector" | "pedal_finish" | "pedal_worldClear"
  | "pedal_levelStart" | "pedal_go" | "pedal_crash" | "pedal_fall" | "pedal_respawn" | "pedal_wall" | "pedal_squeak"
  | "pedal_lowOil" | "pedal_lifeLost" | "pedal_outOfLives" | "pedal_shoot" | "pedal_targetHit" | "pedal_bridge"
  | "pedal_crate" | "pedal_gremlin" | "pedal_gremlinPop" | "pedal_laser" | "pedal_whoosh" | "pedal_tap"
  | "pedal_open" | "pedal_buy" | "pedal_upgrade" | "pedal_birdA" | "pedal_birdB" | "pedal_wind" | "pedal_city"
  | "pedal_owl" | "pedal_crickets" | "pedal_lava" | "pedal_bubbles" | "pedal_gull" | "pedal_gears" | "pedal_chimes"
  | "pedal_frog" | "pedal_beeps" | "pedal_glitch" | "pedal_thunder" | "pedal_crow" | "pedal_space"
  // Blockstorm (scripts/gen_storm_audio.py)
  | "storm_shoot" | "storm_shootDry" | "storm_rocket" | "storm_boom" | "storm_hit" | "storm_hitBlock" | "storm_breakSoft" | "storm_breakWood" | "storm_breakStone"
  | "storm_breakMetal" | "storm_breakGlass" | "storm_breakGloom" | "storm_collapse" | "storm_crumble" | "storm_coreBreak" | "storm_enemyDie" | "storm_enemyDieBig"
  | "storm_growl" | "storm_growlBig" | "storm_hop" | "storm_flap" | "storm_spit" | "storm_splat" | "storm_fuse" | "storm_swing" | "storm_slam" | "storm_hurt"
  | "storm_die" | "storm_jump" | "storm_land" | "storm_coin" | "storm_gem" | "storm_oil" | "storm_heart" | "storm_health" | "storm_power" | "storm_shield"
  | "storm_shieldPop" | "storm_ally" | "storm_arrow" | "storm_sword" | "storm_punch" | "storm_bossRoar" | "storm_warn" | "storm_go" | "storm_clear"
  | "storm_worldClear" | "storm_stageStart" | "storm_lowOil" | "storm_freed" | "storm_beaconHit" | "storm_rift" | "storm_tap" | "storm_open" | "storm_buy"
  | "storm_upgrade" | "storm_whoosh"
  | "storm_birdA" | "storm_birdB" | "storm_wind" | "storm_city" | "storm_owl" | "storm_crickets" | "storm_lava" | "storm_bubbles" | "storm_gull" | "storm_gears"
  | "storm_chimes" | "storm_frog" | "storm_goo" | "storm_beeps" | "storm_glitch" | "storm_drums" | "storm_crow"
  // Voxel Vanguard (scripts/gen_vanguard_audio.py)
  | "vanguard_fire_zapper" | "vanguard_fire_pulse" | "vanguard_fire_scatter" | "vanguard_fire_rail" | "vanguard_fire_boom" | "vanguard_fire_arc"
  | "vanguard_enemyShot" | "vanguard_cannon" | "vanguard_beam" | "vanguard_mortar" | "vanguard_boom" | "vanguard_bossDown" | "vanguard_bossRoar"
  | "vanguard_hit" | "vanguard_hurt" | "vanguard_shieldHit" | "vanguard_jet" | "vanguard_jump" | "vanguard_land" | "vanguard_step" | "vanguard_reload"
  | "vanguard_reloaded" | "vanguard_swap" | "vanguard_coin" | "vanguard_gem" | "vanguard_heart" | "vanguard_oil" | "vanguard_power"
  | "vanguard_lowFuel" | "vanguard_teleport" | "vanguard_wave" | "vanguard_waveClear" | "vanguard_stageClear" | "vanguard_warp" | "vanguard_start"
  | "vanguard_lifeLost" | "vanguard_downed" | "vanguard_revive" | "vanguard_tap" | "vanguard_open" | "vanguard_buy" | "vanguard_upgrade"
  | "vanguard_equip" | "vanguard_birdA" | "vanguard_birdB" | "vanguard_gust" | "vanguard_cricket" | "vanguard_owl" | "vanguard_horn"
  | "vanguard_parrot" | "vanguard_drip" | "vanguard_machine" | "vanguard_lava" | "vanguard_wave2" | "vanguard_gull" | "vanguard_chime"
  | "vanguard_radio" | "vanguard_hum" | "vanguard_fire_twin" | "vanguard_fire_minigun" | "vanguard_fire_laser" | "vanguard_fire_plasma"
  | "vanguard_fire_swarm" | "vanguard_fire_omega" | "vanguard_fire_nova" | "vanguard_fire_storm" | "vanguard_fire_inferno" | "vanguard_throw"
  | "vanguard_emp" | "vanguard_fireBomb" | "vanguard_gravity" | "vanguard_ammo" | "vanguard_bombPick" | "vanguard_gunPick"
  // Crumble Crew (scripts/gen_crumble_audio.py)
  | "crumble_alarm" | "crumble_ammo" | "crumble_beeps" | "crumble_bell" | "crumble_birdA" | "crumble_birdB" | "crumble_blaster" | "crumble_boom"
  | "crumble_boom_big" | "crumble_bounce" | "crumble_buy" | "crumble_cash" | "crumble_chime" | "crumble_clank" | "crumble_coin" | "crumble_collapse"
  | "crumble_crack" | "crumble_cricket" | "crumble_crumble" | "crumble_drill" | "crumble_drill_metal" | "crumble_drip" | "crumble_drone"
  | "crumble_equip" | "crumble_fail" | "crumble_fuse" | "crumble_gem" | "crumble_goal" | "crumble_gold" | "crumble_gull" | "crumble_gust"
  | "crumble_heart" | "crumble_heist_clear" | "crumble_hound" | "crumble_hum" | "crumble_hurt" | "crumble_jump" | "crumble_land" | "crumble_lava"
  | "crumble_machine" | "crumble_oil" | "crumble_open" | "crumble_parrot" | "crumble_power" | "crumble_radio" | "crumble_robot_down"
  | "crumble_robot_hit" | "crumble_robot_shot" | "crumble_rocket" | "crumble_site_clear" | "crumble_smash_brick" | "crumble_smash_glass"
  | "crumble_smash_metal" | "crumble_smash_stone" | "crumble_smash_wood" | "crumble_spray" | "crumble_start" | "crumble_step" | "crumble_surf"
  | "crumble_swing" | "crumble_tap" | "crumble_throw" | "crumble_traffic" | "crumble_turret_shot" | "crumble_upgrade" | "crumble_van_door"
  | "crumble_van_engine" | "crumble_van_horn" | "crumble_vault" | "crumble_warden" | "crumble_warp"
  | "crumble_fire_smg" | "crumble_fire_scatter" | "crumble_fire_laser" | "crumble_fire_plasma" | "crumble_fire_minigun" | "crumble_fire_swarm"
  | "crumble_fire_omega" | "crumble_fire_wrecker" | "crumble_fire_storm" | "crumble_reload" | "crumble_reloaded" | "crumble_emp"
  | "crumble_fireBomb" | "crumble_gravity" | "crumble_bombPick" | "crumble_gunPick"
  // Runaway Toy Express (scripts/gen_express_audio.py)
  | "express_step" | "express_step_iron" | "express_jump" | "express_land" | "express_slide" | "express_swish" | "express_coin" | "express_heart" | "express_power" | "express_magnet"
  | "express_shield" | "express_shield_pop" | "express_boots" | "express_turbo" | "express_double" | "express_ticket" | "express_hit" | "express_fall" | "express_life" | "express_whistle"
  | "express_bell" | "express_clatter" | "express_brake" | "express_steam" | "express_zip" | "express_cow" | "express_smash" | "express_barrel" | "express_fuse" | "express_boom"
  | "express_rock" | "express_thunder" | "express_lasso" | "express_lasso_hit" | "express_laugh" | "express_outlaw_down" | "express_banner" | "express_leg_clear" | "express_stage_clear" | "express_start"
  | "express_warn" | "express_crane" | "express_cheer" | "express_tap" | "express_open" | "express_buy" | "express_upgrade" | "express_equip" | "express_fail"
  // Jetstorm Squadron (scripts/gen_jet_audio.py)
  | "jet_gun_twin" | "jet_gun_gatling" | "jet_gun_heavy" | "jet_gun_plasma" | "jet_gun_rail" | "jet_missile" | "jet_swarm" | "jet_hammer" | "jet_lock" | "jet_locked"
  | "jet_bomb" | "jet_boom" | "jet_boom_big" | "jet_flak" | "jet_hit" | "jet_hurt" | "jet_warn" | "jet_pullup" | "jet_flare" | "jet_boost"
  | "jet_coin" | "jet_repair" | "jet_life" | "jet_power" | "jet_ammo" | "jet_radio" | "jet_down" | "jet_sink" | "jet_crash" | "jet_respawn"
  | "jet_phase" | "jet_phase_clear" | "jet_stage_clear" | "jet_fail" | "jet_start" | "jet_boss" | "jet_tap" | "jet_open" | "jet_buy" | "jet_upgrade"
  | "jet_equip"
  // Skybrawl Aces (scripts/gen_brawl_audio.py)
  | "brawl_gun_mg" | "brawl_gun_mg2" | "brawl_gun_cannon" | "brawl_gun_buzz" | "brawl_gun_scatter" | "brawl_gun_lance" | "brawl_gun_tesla" | "brawl_gun_beam" | "brawl_rocket" | "brawl_swarm"
  | "brawl_bolt" | "brawl_bomb" | "brawl_boom" | "brawl_boom_big" | "brawl_splash" | "brawl_flak" | "brawl_hit" | "brawl_hurt" | "brawl_ping" | "brawl_pop"
  | "brawl_down" | "brawl_crash" | "brawl_coin" | "brawl_ring" | "brawl_life" | "brawl_repair" | "brawl_power" | "brawl_ammo" | "brawl_shield" | "brawl_turbo"
  | "brawl_flip" | "brawl_roll" | "brawl_warn" | "brawl_pullup" | "brawl_respawn" | "brawl_round" | "brawl_round_clear" | "brawl_stage_clear" | "brawl_fail" | "brawl_start"
  | "brawl_boss" | "brawl_ace" | "brawl_kill" | "brawl_streak" | "brawl_tap" | "brawl_open" | "brawl_buy" | "brawl_upgrade" | "brawl_equip" | "brawl_whoosh"
  // Horde Breakers (scripts/gen_horde_audio.py)
  | "horde_gun_rifle" | "horde_gun_smg" | "horde_gun_shotgun" | "horde_gun_minigun" | "horde_gun_rocket" | "horde_gun_flamer" | "horde_gun_laser" | "horde_gun_tesla" | "horde_grenade" | "horde_airstrike"
  | "horde_napalm" | "horde_freeze" | "horde_mortar" | "horde_nuke" | "horde_boom" | "horde_boom_big" | "horde_splat" | "horde_groan" | "horde_growl" | "horde_screech"
  | "horde_crow" | "horde_spit" | "horde_acid" | "horde_hit" | "horde_hurt" | "horde_bite" | "horde_pop" | "horde_coin" | "horde_life" | "horde_medkit"
  | "horde_power" | "horde_recruit" | "horde_gate" | "horde_gate_bad" | "horde_crate" | "horde_cage" | "horde_shield" | "horde_warn" | "horde_stomp" | "horde_throw"
  | "horde_roar" | "horde_respawn" | "horde_sector" | "horde_sector_clear" | "horde_stage_clear" | "horde_fail" | "horde_start" | "horde_boss" | "horde_tap" | "horde_open"
  | "horde_buy" | "horde_upgrade" | "horde_equip" | "horde_combo" | "horde_whoosh"
  // Finley's Reef Rescue (scripts/gen_finley_audio.py)
  | "fin_tap" | "fin_open" | "fin_buy" | "fin_equip" | "fin_pin" | "fin_pinStuck" | "fin_pour" | "fin_splash" | "fin_fill" | "fin_lavaPour" | "fin_hiss" | "fin_stone"
  | "fin_oozePour" | "fin_bubble" | "fin_fizz" | "fin_spoil" | "fin_burn" | "fin_poison" | "fin_boom" | "fin_fuse" | "fin_chomp" | "fin_snap" | "fin_bite" | "fin_strand"
  | "fin_piranha" | "fin_zap" | "fin_pearl" | "fin_coin" | "fin_gold" | "fin_rotate" | "fin_rotateBolt" | "fin_flow" | "fin_flowDone" | "fin_eelWake" | "fin_noMoves" | "fin_whoosh"
  | "fin_smash" | "fin_pop" | "fin_snip" | "fin_lullaby" | "fin_toot" | "fin_pinch" | "fin_cannon" | "fin_plug" | "fin_drain" | "fin_unlock" | "fin_boing" | "fin_crack"
  | "fin_sizzle" | "fin_glow" | "fin_feathers" | "fin_munch" | "fin_stuck" | "fin_happy" | "fin_cheer" | "fin_scared" | "fin_oops" | "fin_fail" | "fin_win" | "fin_roomClear"
  | "fin_stageClear" | "fin_nextStage" | "fin_stageStart" | "fin_swim" | "fin_hint" | "fin_bossIntro" | "fin_bossRoar" | "fin_bossHit" | "fin_bossDown" | "fin_bubbles" | "fin_whale" | "fin_reef"
  | "fin_creak" | "fin_bell" | "fin_ice" | "fin_rumble" | "fin_hiss2" | "fin_deep" | "fin_chime" | "fin_frogs" | "fin_storm"
  // Moonblade Ninja (scripts/gen_moon_audio.py)
  | "moon_tap" | "moon_open" | "moon_buy" | "moon_upgrade" | "moon_equip" | "moon_step" | "moon_jump" | "moon_djump" | "moon_land" | "moon_wallslide" | "moon_walljump" | "moon_dash"
  | "moon_slash1" | "moon_slash2" | "moon_slash3" | "moon_airslash" | "moon_dstab" | "moon_hit" | "moon_hitHeavy" | "moon_kill" | "moon_clank" | "moon_parry" | "moon_throw" | "moon_starHit"
  | "moon_hurt" | "moon_down" | "moon_respawn" | "moon_heal" | "moon_coin" | "moon_orb" | "moon_scroll" | "moon_mooncoin" | "moon_heart" | "moon_starsPick" | "moon_cage" | "moon_thanks"
  | "moon_lanternLit" | "moon_checkpoint" | "moon_gateOpen" | "moon_gateSealed" | "moon_stageStart" | "moon_stageClear" | "moon_nextStage" | "moon_missionDone" | "moon_spring" | "moon_hook" | "moon_swing" | "moon_crumble"
  | "moon_splash" | "moon_fall" | "moon_crescent" | "moon_whirl" | "moon_quake" | "moon_inferno" | "moon_frost" | "moon_clone" | "moon_skillReady" | "moon_alert" | "moon_growl" | "moon_thrust"
  | "moon_foeSlash" | "moon_dashFoe" | "moon_bark" | "moon_bite" | "moon_slam" | "moon_bow" | "moon_arrowHit" | "moon_cock" | "moon_gun" | "moon_throwFoe" | "moon_fuse" | "moon_boom"
  | "moon_caw" | "moon_fireball" | "moon_spiderDrop" | "moon_foeHurt" | "moon_foeDie" | "moon_alarm" | "moon_takedown" | "moon_bossIntro" | "moon_roar" | "moon_bossDash" | "moon_bossLeap" | "moon_bossSlash"
  | "moon_bossFan" | "moon_bossCall" | "moon_spikeUp" | "moon_charge" | "moon_beam" | "moon_vanish" | "moon_gust" | "moon_bubble" | "moon_splashUp" | "moon_bossDown" | "moon_bossPhase" | "moon_saw"
  | "moon_flame" | "moon_pendulum" | "moon_barrier" | "moon_crickets" | "moon_bambooWind" | "moon_owl" | "moon_birds" | "moon_templeBell" | "moon_wind" | "moon_fire" | "moon_bell" | "moon_waterfall"
  | "moon_frogs" | "moon_snowWind" | "moon_rain" | "moon_cityHum" | "moon_thunder" | "moon_drip" | "moon_cave" | "moon_waves" | "moon_chimes" | "moon_spirit"
  // Sugarfall (scripts/gen_sugar_audio.py)
  | "sugar_tap" | "sugar_open" | "sugar_close" | "sugar_buy" | "sugar_coin" | "sugar_select" | "sugar_swap" | "sugar_nope" | "sugar_land" | "sugar_pop" | "sugar_pop2" | "sugar_sweet1"
  | "sugar_sweet2" | "sugar_sweet3" | "sugar_sweet4" | "sugar_sweet5" | "sugar_shuffle" | "sugar_hint" | "sugar_makeRocket" | "sugar_makeBomb" | "sugar_makePixie" | "sugar_makePrism" | "sugar_rocket" | "sugar_bomb"
  | "sugar_pixie" | "sugar_pixieHit" | "sugar_prism" | "sugar_cross" | "sugar_megabomb" | "sugar_wipe" | "sugar_convert" | "sugar_jelly" | "sugar_frost" | "sugar_frostBreak" | "sugar_crate" | "sugar_crateBreak"
  | "sugar_choco" | "sugar_chocoSpread" | "sugar_lockBreak" | "sugar_treatDrop" | "sugar_treatLand" | "sugar_goalTick" | "sugar_goalDone" | "sugar_movesLow" | "sugar_outOfMoves" | "sugar_roundClear" | "sugar_stageClear" | "sugar_stageStart"
  | "sugar_nextStage" | "sugar_roundStart" | "sugar_rushRocket" | "sugar_star" | "sugar_bossIntro" | "sugar_bossRoar" | "sugar_bossHit" | "sugar_bossHurt" | "sugar_bossCast" | "sugar_bossAttack" | "sugar_bossDown" | "sugar_rivalMove"
  | "sugar_rivalTaunt" | "sugar_duelWin" | "sugar_duelLose" | "sugar_cheer" | "sugar_worry" | "sugar_friendCheer" | "sugar_birds" | "sugar_breeze" | "sugar_chimes" | "sugar_wind" | "sugar_rattle" | "sugar_hawk"
  | "sugar_snowWind" | "sugar_bells" | "sugar_frogs" | "sugar_crickets" | "sugar_bubbleGlug" | "sugar_cityHum" | "sugar_rain" | "sugar_fizz" | "sugar_whale" | "sugar_waves" | "sugar_owl" | "sugar_bats"
  | "sugar_bell" | "sugar_lava" | "sugar_rumble" | "sugar_fire" | "sugar_drip" | "sugar_cave" | "sugar_crystal" | "sugar_stream" | "sugar_cosmic"
  // Cubecake Merge (scripts/gen_cubecake_audio.py)
  | "cubecake_tap" | "cubecake_open" | "cubecake_close" | "cubecake_buy" | "cubecake_coin" | "cubecake_nope" | "cubecake_pick" | "cubecake_place" | "cubecake_crank" | "cubecake_drop" | "cubecake_merge" | "cubecake_combo1"
  | "cubecake_combo2" | "cubecake_combo3" | "cubecake_combo4" | "cubecake_newTier" | "cubecake_royal" | "cubecake_whisk" | "cubecake_spoon" | "cubecake_ribbon" | "cubecake_unwrap" | "cubecake_ice" | "cubecake_thaw" | "cubecake_splat"
  | "cubecake_sourPop" | "cubecake_sourThrow" | "cubecake_star" | "cubecake_starIn" | "cubecake_serve" | "cubecake_pay" | "cubecake_cheer" | "cubecake_huff" | "cubecake_doorbell" | "cubecake_stageStart" | "cubecake_nextStage" | "cubecake_stageClear"
  | "cubecake_fail" | "cubecake_sugarLow" | "cubecake_goal" | "cubecake_bossIntro" | "cubecake_bossLaugh" | "cubecake_bossHit" | "cubecake_bossDown" | "cubecake_chatter" | "cubecake_birds" | "cubecake_waves" | "cubecake_gulls" | "cubecake_steam"
  | "cubecake_machines" | "cubecake_bubble" | "cubecake_rain" | "cubecake_city" | "cubecake_fire" | "cubecake_bells" | "cubecake_wind" | "cubecake_chimes" | "cubecake_beeps" | "cubecake_creak" | "cubecake_stream" | "cubecake_cosmic"
  // Blockshot Rivals (scripts/gen_rivals_audio.py)
  | "rivals_ar" | "rivals_burst" | "rivals_kilo" | "rivals_smg" | "rivals_shotgun" | "rivals_sniper" | "rivals_dmr" | "rivals_lmg" | "rivals_pulse" | "rivals_bow" | "rivals_paint" | "rivals_pistol"
  | "rivals_cannon" | "rivals_star" | "rivals_minigun" | "rivals_rocket" | "rivals_popper" | "rivals_laser" | "rivals_magOut" | "rivals_magIn" | "rivals_pump" | "rivals_bolt" | "rivals_dry" | "rivals_swap"
  | "rivals_drawBow" | "rivals_slash" | "rivals_slashHit" | "rivals_swing" | "rivals_katana" | "rivals_throw" | "rivals_bounce" | "rivals_boom" | "rivals_boomBig" | "rivals_flashbang" | "rivals_smokeHiss" | "rivals_stick"
  | "rivals_shock" | "rivals_fire" | "rivals_beep" | "rivals_hit" | "rivals_head" | "rivals_armor" | "rivals_kill" | "rivals_headKill" | "rivals_cover" | "rivals_whiz" | "rivals_hurt" | "rivals_hurtBig"
  | "rivals_grunt" | "rivals_down" | "rivals_respawn" | "rivals_spawnShield" | "rivals_step" | "rivals_jump" | "rivals_land" | "rivals_slide" | "rivals_jumpPad" | "rivals_dash" | "rivals_jet" | "rivals_ready"
  | "rivals_overdrive" | "rivals_bubble" | "rivals_blink" | "rivals_heal" | "rivals_scan" | "rivals_airstrikeCall" | "rivals_jetpack" | "rivals_cloak" | "rivals_drone" | "rivals_zap" | "rivals_barrage" | "rivals_flagTake"
  | "rivals_flagDrop" | "rivals_flagReturn" | "rivals_flagCapture" | "rivals_zoneTick" | "rivals_zoneTaken" | "rivals_zoneLost" | "rivals_plant" | "rivals_defuse" | "rivals_bombTick" | "rivals_bombBeep" | "rivals_bombBoom" | "rivals_vipHurt"
  | "rivals_vipSafe" | "rivals_bounty" | "rivals_hillMove" | "rivals_supplyPlane" | "rivals_crateLand" | "rivals_pickup" | "rivals_healthPack" | "rivals_powerGun" | "rivals_roundStart" | "rivals_roundWin" | "rivals_roundLose" | "rivals_matchPoint"
  | "rivals_stageStart" | "rivals_stageClear" | "rivals_streak2" | "rivals_streak3" | "rivals_streak5" | "rivals_streak10" | "rivals_firstBlood" | "rivals_champIntro" | "rivals_champDown" | "rivals_countdown" | "rivals_go" | "rivals_horn"
  | "rivals_whistle" | "rivals_cheer" | "rivals_cheerBig" | "rivals_aww" | "rivals_crowdRoar" | "rivals_clap" | "rivals_tap" | "rivals_open" | "rivals_buy" | "rivals_upgrade" | "rivals_equip" | "rivals_ambCrowd"
  | "rivals_ambCity" | "rivals_ambWind" | "rivals_ambGulls" | "rivals_ambWaves" | "rivals_ambBirds" | "rivals_ambJungle" | "rivals_ambLava" | "rivals_ambDrip" | "rivals_ambHum" | "rivals_ambOwl" | "rivals_ambIce" | "rivals_ambDesert"
  | "rivals_ambSpace" | "rivals_ambGears" | "rivals_ambChimes"
  // Cubeland Commando (scripts/gen_commando_audio.py)
  | "commando_pistol" | "commando_smg" | "commando_shotgun" | "commando_rifle" | "commando_twins" | "commando_sniper" | "commando_lmg" | "commando_launcher" | "commando_crystal" | "commando_frost" | "commando_flame" | "commando_rail"
  | "commando_minigun" | "commando_bazooka" | "commando_laser" | "commando_tntcannon" | "commando_magOut" | "commando_magIn" | "commando_pump" | "commando_dry" | "commando_knife" | "commando_knifeHit" | "commando_swap" | "commando_throw"
  | "commando_bounce" | "commando_boom" | "commando_boomBig" | "commando_boomHuge" | "commando_fire" | "commando_freeze" | "commando_shock" | "commando_vortex" | "commando_turret" | "commando_hit" | "commando_head" | "commando_armor"
  | "commando_cover" | "commando_riftHit" | "commando_riftSeal" | "commando_grunt" | "commando_growl" | "commando_moan" | "commando_rattle" | "commando_hiss" | "commando_squish" | "commando_flap" | "commando_rumble" | "commando_bow"
  | "commando_spit" | "commando_hex" | "commando_fuse" | "commando_blink" | "commando_dig" | "commando_burst" | "commando_claw" | "commando_smash" | "commando_pop" | "commando_poof" | "commando_bossRoar" | "commando_bossSlam"
  | "commando_bossStep" | "commando_bossCharge" | "commando_hurt" | "commando_hurtBig" | "commando_heal" | "commando_jump" | "commando_land" | "commando_dash" | "commando_slam" | "commando_ready" | "commando_down" | "commando_respawn"
  | "commando_step" | "commando_gem" | "commando_heart" | "commando_power" | "commando_nuke" | "commando_x2" | "commando_shield" | "commando_totemStart" | "commando_totemOn" | "commando_free" | "commando_safe" | "commando_grab"
  | "commando_alarm" | "commando_objDown" | "commando_lantern" | "commando_cartRoll" | "commando_cartArrive" | "commando_tntTick" | "commando_defuse" | "commando_bell" | "commando_blightBurn" | "commando_purify" | "commando_waveHorn" | "commando_waveClear"
  | "commando_phaseClear" | "commando_stageStart" | "commando_stageClear" | "commando_champ" | "commando_bossIntro" | "commando_tick" | "commando_go" | "commando_tap" | "commando_open" | "commando_buy" | "commando_upgrade" | "commando_equip"
  | "commando_ambWind" | "commando_ambRain" | "commando_ambGulls" | "commando_ambCrickets" | "commando_ambBirds" | "commando_ambOwl" | "commando_ambDesert" | "commando_ambIce" | "commando_ambChimes" | "commando_ambFrogs" | "commando_ambCrows" | "commando_ambLava"
  | "commando_ambDrip" | "commando_ambHum" | "commando_ambWaves" | "commando_ambJungle" | "commando_ambGears" | "commando_ambBells"
  // Sinkhole Havoc (scripts/gen_sink_audio.py)
  | "sink_gulp" | "sink_gulp_mid" | "sink_gulp_big" | "sink_gulp_huge" | "sink_crunch" | "sink_glass" | "sink_scream" | "sink_honk" | "sink_moo" | "sink_bark" | "sink_cluck" | "sink_splash"
  | "sink_crumble" | "sink_rumble" | "sink_coin" | "sink_gem" | "sink_power" | "sink_heart" | "sink_sizeup" | "sink_sizeup_big" | "sink_combo" | "sink_frenzy" | "sink_shot" | "sink_twin"
  | "sink_scatter" | "sink_rail" | "sink_rocket" | "sink_tesla" | "sink_mortar" | "sink_hit" | "sink_hit_bld" | "sink_throw" | "sink_boom" | "sink_boom_big" | "sink_freeze" | "sink_magnet"
  | "sink_nova" | "sink_eat_rival" | "sink_eaten" | "sink_respawn" | "sink_shield" | "sink_turbo" | "sink_warn" | "sink_stomp" | "sink_roar" | "sink_laser" | "sink_siren" | "sink_train"
  | "sink_drop" | "sink_land" | "sink_phase" | "sink_phase_clear" | "sink_stage_clear" | "sink_fail" | "sink_start" | "sink_boss" | "sink_tap" | "sink_open" | "sink_buy" | "sink_upgrade"
  | "sink_equip" | "sink_whoosh"
  // Wishwater Isles (scripts/gen_wish_audio.py)
  | "wish_tap" | "wish_open" | "wish_buy" | "wish_equip" | "wish_upgrade" | "wish_start" | "wish_coin" | "wish_coins" | "wish_gem" | "wish_heart" | "wish_power" | "wish_star"
  | "wish_pearl" | "wish_item" | "wish_serve" | "wish_bell" | "wish_build" | "wish_built" | "wish_chest" | "wish_dig" | "wish_cage" | "wish_cheer" | "wish_jump" | "wish_jump2"
  | "wish_land" | "wish_splash" | "wish_hurt" | "wish_ko" | "wish_respawn" | "wish_whoosh" | "wish_bounce" | "wish_pop" | "wish_bubble" | "wish_seed" | "wish_scatter" | "wish_cannon"
  | "wish_rocket" | "wish_zap" | "wish_beam" | "wish_mortar" | "wish_comet" | "wish_hit" | "wish_splat" | "wish_clank" | "wish_shield" | "wish_throw" | "wish_boom" | "wish_boom_big"
  | "wish_jelly" | "wish_freeze" | "wish_thunder" | "wish_nova" | "wish_chitter" | "wish_squeak" | "wish_sling" | "wish_fuse" | "wish_kart" | "wish_tank" | "wish_glide" | "wish_burrow"
  | "wish_laugh" | "wish_cast" | "wish_bite" | "wish_reel" | "wish_catch" | "wish_snap" | "wish_phase" | "wish_phase_clear" | "wish_stage_clear" | "wish_wave" | "wish_fail" | "wish_warn"
  | "wish_boss" | "wish_boss_hit" | "wish_boss_down" | "wish_slam" | "wish_laser" | "wish_crash" | "wish_tick"
  // Tankjack City (scripts/gen_tj_audio.py)
  | "tj_tap" | "tj_open" | "tj_buy" | "tj_equip" | "tj_upgrade" | "tj_start" | "tj_coin" | "tj_cash" | "tj_heart" | "tj_repair" | "tj_power" | "tj_shield"
  | "tj_nitro" | "tj_crate" | "tj_step" | "tj_hop" | "tj_land_foot" | "tj_door" | "tj_jack" | "tj_ignite" | "tj_hurt" | "tj_wasted" | "tj_paint" | "tj_scream"
  | "tj_wanted" | "tj_cleared" | "tj_track" | "tj_skid" | "tj_crash" | "tj_crash_big" | "tj_scrape" | "tj_horn" | "tj_glass" | "tj_jump" | "tj_land" | "tj_siren"
  | "tj_whoop" | "tj_rev" | "tj_pistol" | "tj_smg" | "tj_shotgun" | "tj_rifle" | "tj_rocket" | "tj_rail" | "tj_tesla" | "tj_burst" | "tj_minigun" | "tj_laser"
  | "tj_barrage" | "tj_enemy_shot" | "tj_enemy_mg" | "tj_enemy_rocket" | "tj_ricochet" | "tj_hit" | "tj_hit_armor" | "tj_throw" | "tj_drop" | "tj_pop" | "tj_emp" | "tj_shock"
  | "tj_flame" | "tj_beep" | "tj_jet" | "tj_whistle" | "tj_boom" | "tj_boom_big" | "tj_cluster" | "tj_takedown" | "tj_wrecked" | "tj_respawn" | "tj_checkpoint" | "tj_pickup"
  | "tj_deliver" | "tj_tick" | "tj_alarm" | "tj_warn" | "tj_radio" | "tj_chopper" | "tj_boss" | "tj_cannon" | "tj_slam" | "tj_thunder" | "tj_train" | "tj_train_horn"
  | "tj_phase" | "tj_phase_clear" | "tj_stage_clear" | "tj_fail" | "tj_combo" | "tj_whoosh"
  // Route Rumble (scripts/gen_rr_audio.py)
  | "rr_tap" | "rr_open" | "rr_buy" | "rr_equip" | "rr_upgrade" | "rr_start" | "rr_coin" | "rr_cash" | "rr_heart" | "rr_repair" | "rr_power"
  | "rr_shield" | "rr_nitro" | "rr_crate" | "rr_step" | "rr_hop" | "rr_land_foot" | "rr_door" | "rr_jack" | "rr_ignite" | "rr_hurt" | "rr_wasted"
  | "rr_paint" | "rr_scream" | "rr_wanted" | "rr_cleared" | "rr_track" | "rr_skid" | "rr_crash" | "rr_crash_big" | "rr_scrape" | "rr_horn"
  | "rr_glass" | "rr_jump" | "rr_land" | "rr_siren" | "rr_whoop" | "rr_rev" | "rr_pistol" | "rr_smg" | "rr_shotgun" | "rr_rifle" | "rr_rocket"
  | "rr_rail" | "rr_tesla" | "rr_burst" | "rr_minigun" | "rr_laser" | "rr_barrage" | "rr_enemy_shot" | "rr_enemy_mg" | "rr_enemy_rocket"
  | "rr_ricochet" | "rr_hit" | "rr_hit_armor" | "rr_throw" | "rr_drop" | "rr_pop" | "rr_emp" | "rr_shock" | "rr_flame" | "rr_beep" | "rr_jet"
  | "rr_whistle" | "rr_boom" | "rr_boom_big" | "rr_cluster" | "rr_takedown" | "rr_wrecked" | "rr_respawn" | "rr_checkpoint" | "rr_pickup"
  | "rr_deliver" | "rr_tick" | "rr_alarm" | "rr_warn" | "rr_radio" | "rr_chopper" | "rr_boss" | "rr_cannon" | "rr_slam" | "rr_thunder" | "rr_train"
  | "rr_train_horn" | "rr_phase" | "rr_phase_clear" | "rr_stage_clear" | "rr_fail" | "rr_combo" | "rr_whoosh" | "rr_bell" | "rr_hiss" | "rr_ticket"
  | "rr_wash"
  // Afterglow Drive (scripts/gen_ag_audio.py)
  | "ag_tap" | "ag_open" | "ag_buy" | "ag_equip" | "ag_upgrade" | "ag_start" | "ag_coin" | "ag_cash" | "ag_heart" | "ag_repair" | "ag_power"
  | "ag_shield" | "ag_nitro" | "ag_crate" | "ag_step" | "ag_hop" | "ag_land_foot" | "ag_door" | "ag_jack" | "ag_ignite" | "ag_hurt" | "ag_wasted"
  | "ag_paint" | "ag_scream" | "ag_wanted" | "ag_cleared" | "ag_track" | "ag_skid" | "ag_crash" | "ag_crash_big" | "ag_scrape" | "ag_horn" | "ag_glass"
  | "ag_jump" | "ag_land" | "ag_siren" | "ag_whoop" | "ag_rev" | "ag_pistol" | "ag_smg" | "ag_shotgun" | "ag_rifle" | "ag_rocket" | "ag_rail"
  | "ag_tesla" | "ag_burst" | "ag_minigun" | "ag_laser" | "ag_barrage" | "ag_enemy_shot" | "ag_enemy_mg" | "ag_enemy_rocket" | "ag_ricochet" | "ag_hit" | "ag_hit_armor"
  | "ag_throw" | "ag_drop" | "ag_pop" | "ag_emp" | "ag_shock" | "ag_flame" | "ag_beep" | "ag_jet" | "ag_whistle" | "ag_boom" | "ag_boom_big"
  | "ag_cluster" | "ag_takedown" | "ag_wrecked" | "ag_respawn" | "ag_checkpoint" | "ag_pickup" | "ag_deliver" | "ag_tick" | "ag_alarm" | "ag_warn" | "ag_radio"
  | "ag_chopper" | "ag_boss" | "ag_cannon" | "ag_slam" | "ag_thunder" | "ag_train" | "ag_train_horn" | "ag_phase" | "ag_phase_clear" | "ag_stage_clear" | "ag_fail"
  | "ag_combo" | "ag_whoosh" | "ag_bov" | "ag_camera" | "ag_squeal" | "ag_wash" | "ag_gem" | "ag_flip"
  // Boulevard Blitz (scripts/gen_bb_audio.py)
  | "bb_tap" | "bb_open" | "bb_buy" | "bb_equip" | "bb_upgrade" | "bb_start" | "bb_coin" | "bb_cash" | "bb_heart" | "bb_repair" | "bb_power"
  | "bb_shield" | "bb_nitro" | "bb_crate" | "bb_step" | "bb_hop" | "bb_land_foot" | "bb_door" | "bb_jack" | "bb_ignite" | "bb_hurt" | "bb_wasted"
  | "bb_paint" | "bb_scream" | "bb_wanted" | "bb_cleared" | "bb_track" | "bb_skid" | "bb_crash" | "bb_crash_big" | "bb_scrape" | "bb_horn" | "bb_glass"
  | "bb_jump" | "bb_land" | "bb_siren" | "bb_whoop" | "bb_rev" | "bb_pistol" | "bb_smg" | "bb_shotgun" | "bb_rifle" | "bb_rocket" | "bb_rail"
  | "bb_tesla" | "bb_burst" | "bb_minigun" | "bb_laser" | "bb_barrage" | "bb_enemy_shot" | "bb_enemy_mg" | "bb_enemy_rocket" | "bb_ricochet" | "bb_hit" | "bb_hit_armor"
  | "bb_throw" | "bb_drop" | "bb_pop" | "bb_emp" | "bb_shock" | "bb_flame" | "bb_beep" | "bb_jet" | "bb_whistle" | "bb_boom" | "bb_boom_big"
  | "bb_cluster" | "bb_takedown" | "bb_wrecked" | "bb_respawn" | "bb_checkpoint" | "bb_pickup" | "bb_deliver" | "bb_tick" | "bb_alarm" | "bb_warn" | "bb_radio"
  | "bb_chopper" | "bb_boss" | "bb_cannon" | "bb_slam" | "bb_thunder" | "bb_train" | "bb_train_horn" | "bb_phase" | "bb_phase_clear" | "bb_stage_clear" | "bb_fail"
  | "bb_combo" | "bb_whoosh" | "bb_bov" | "bb_camera" | "bb_squeal" | "bb_wash"
  // Siren Strike (scripts/gen_siren_audio.py)
  | "siren_tap" | "siren_open" | "siren_buy" | "siren_equip" | "siren_upgrade" | "siren_start" | "siren_coin" | "siren_cash" | "siren_heart" | "siren_repair" | "siren_power" | "siren_shield"
  | "siren_nitro" | "siren_crate" | "siren_evidence" | "siren_skid" | "siren_crash" | "siren_crash_big" | "siren_scrape" | "siren_horn" | "siren_glass" | "siren_jump" | "siren_land" | "siren_siren"
  | "siren_whoop" | "siren_rev" | "siren_twin" | "siren_hammer" | "siren_scatter" | "siren_rocket" | "siren_rail" | "siren_tesla" | "siren_flak" | "siren_plasma" | "siren_gatling" | "siren_laser"
  | "siren_barrage" | "siren_enemy_shot" | "siren_enemy_mg" | "siren_enemy_rocket" | "siren_ricochet" | "siren_hit" | "siren_hit_armor" | "siren_throw" | "siren_drop" | "siren_spikes" | "siren_pop" | "siren_emp"
  | "siren_shock" | "siren_flame" | "siren_beep" | "siren_jet" | "siren_whistle" | "siren_boom" | "siren_boom_big" | "siren_cluster" | "siren_takedown" | "siren_wrecked" | "siren_respawn" | "siren_checkpoint"
  | "siren_pickup" | "siren_deliver" | "siren_defused" | "siren_tick" | "siren_alarm" | "siren_warn" | "siren_radio" | "siren_chopper" | "siren_boss" | "siren_cannon" | "siren_slam" | "siren_thunder"
  | "siren_phase" | "siren_phase_clear" | "siren_stage_clear" | "siren_fail" | "siren_combo" | "siren_whoosh"
  // Featherbolt Wars (scripts/gen_bolt_audio.py)
  | "bolt_tap" | "bolt_open" | "bolt_buy" | "bolt_equip" | "bolt_upgrade" | "bolt_start" | "bolt_stretch" | "bolt_launch" | "bolt_whoosh" | "bolt_cry" | "bolt_cry2"
  | "bolt_wood_hit" | "bolt_wood_break" | "bolt_glass_break" | "bolt_ice_break" | "bolt_stone_hit" | "bolt_stone_break" | "bolt_metal_hit" | "bolt_metal_break" | "bolt_thud" | "bolt_boom" | "bolt_boom_big"
  | "bolt_fuse" | "bolt_fire" | "bolt_freeze" | "bolt_zap" | "bolt_drill" | "bolt_dash" | "bolt_split" | "bolt_boomerang" | "bolt_drop" | "bolt_grow" | "bolt_foe_hurt"
  | "bolt_foe_ko" | "bolt_laugh" | "bolt_taunt" | "bolt_splash" | "bolt_coin" | "bolt_coins" | "bolt_heart" | "bolt_power" | "bolt_crate" | "bolt_pop" | "bolt_egg_free"
  | "bolt_crown" | "bolt_cannon" | "bolt_shell" | "bolt_shield" | "bolt_boss" | "bolt_boss_hit" | "bolt_boss_down" | "bolt_fort_start" | "bolt_fort_clear" | "bolt_fail" | "bolt_stage_clear"
  | "bolt_new_bird" | "bolt_travel" | "bolt_star" | "bolt_tick" | "bolt_bonus"
  // Valet Vendetta (scripts/gen_valet_audio.py)
  | "valet_tap" | "valet_open" | "valet_buy" | "valet_equip" | "valet_upgrade" | "valet_start" | "valet_door" | "valet_ignition" | "valet_rev" | "valet_horn" | "valet_skid"
  | "valet_drift" | "valet_handbrake" | "valet_gear" | "valet_beep" | "valet_nitro" | "valet_bump" | "valet_crash" | "valet_scrape" | "valet_glass" | "valet_cone" | "valet_park"
  | "valet_perfect" | "valet_lock" | "valet_keys" | "valet_step" | "valet_smg" | "valet_twin" | "valet_scatter" | "valet_rocket" | "valet_zap" | "valet_laser" | "valet_minigun"
  | "valet_plasma" | "valet_ping" | "valet_drop" | "valet_boom" | "valet_boom_big" | "valet_oil" | "valet_spikes" | "valet_pop" | "valet_emp" | "valet_smoke" | "valet_stick"
  | "valet_power" | "valet_shield" | "valet_ghost" | "valet_slowmo" | "valet_wave" | "valet_radar" | "valet_magnet" | "valet_repair" | "valet_coin" | "valet_coins" | "valet_heart"
  | "valet_crate" | "valet_can" | "valet_alarm" | "valet_spotted" | "valet_whistle" | "valet_gang_horn" | "valet_taunt" | "valet_wreck" | "valet_ouch" | "valet_boss" | "valet_boss_hit"
  | "valet_boss_down" | "valet_flame" | "valet_mortar" | "valet_swing" | "valet_job" | "valet_job_clear" | "valet_fail" | "valet_busted" | "valet_stage_clear" | "valet_new_car" | "valet_star"
  | "valet_tick" | "valet_bonus" | "valet_heart_lost" | "valet_travel"
  // Cliffhanger Coach (scripts/gen_coach_audio.py)
  | "coach_tap" | "coach_open" | "coach_buy" | "coach_equip" | "coach_upgrade" | "coach_start" | "coach_whoosh" | "coach_coin" | "coach_cash" | "coach_heart" | "coach_power" | "coach_belt"
  | "coach_shield" | "coach_magnet" | "coach_slowmo" | "coach_crate" | "coach_horn" | "coach_horn_car" | "coach_brake" | "coach_skid" | "coach_bump" | "coach_thud" | "coach_rumble" | "coach_crash"
  | "coach_crash_big" | "coach_scrape" | "coach_rail" | "coach_jump" | "coach_land" | "coach_hiss" | "coach_bell" | "coach_whoa" | "coach_yelp" | "coach_wee" | "coach_cheer" | "coach_grumble"
  | "coach_hop" | "coach_splash" | "coach_bonk" | "coach_yay" | "coach_stop_near" | "coach_boarded" | "coach_fare" | "coach_star" | "coach_missed" | "coach_pop" | "coach_bubble" | "coach_pie"
  | "coach_paint" | "coach_rocket" | "coach_zap" | "coach_snow" | "coach_laser" | "coach_hit" | "coach_splat" | "coach_boom" | "coach_boom_big" | "coach_raider" | "coach_rascal" | "coach_hook"
  | "coach_goo" | "coach_takedown" | "coach_banana" | "coach_glue" | "coach_drop" | "coach_firework" | "coach_drum" | "coach_plane" | "coach_whistle" | "coach_rocks" | "coach_warn" | "coach_gust"
  | "coach_storm" | "coach_moo" | "coach_baa" | "coach_leg" | "coach_leg_clear" | "coach_stage_clear" | "coach_boss" | "coach_slam" | "coach_fail" | "coach_tick" | "coach_combo" | "coach_region"
  // Sunfang Run (scripts/gen_fang_audio.py)
  | "fang_tap" | "fang_open" | "fang_buy" | "fang_equip" | "fang_upgrade" | "fang_start" | "fang_step" | "fang_jump" | "fang_land" | "fang_slide" | "fang_swish" | "fang_turn"
  | "fang_stumble" | "fang_fall" | "fang_splash" | "fang_whoosh" | "fang_rail" | "fang_zip" | "fang_flap" | "fang_creak" | "fang_crumble" | "fang_blade" | "fang_saw" | "fang_fire"
  | "fang_gate" | "fang_boulder" | "fang_dart" | "fang_spark" | "fang_twin" | "fang_scatter" | "fang_rifle" | "fang_arc" | "fang_rocket" | "fang_flame" | "fang_minigun" | "fang_hit"
  | "fang_shatter" | "fang_squawk" | "fang_boom" | "fang_boom_big" | "fang_frost" | "fang_thunder" | "fang_cluster" | "fang_smoke" | "fang_throw" | "fang_crate" | "fang_power"
  | "fang_magnet" | "fang_shield" | "fang_shield_hit" | "fang_boost" | "fang_wings" | "fang_double" | "fang_slowmo" | "fang_coin" | "fang_coins" | "fang_gem" | "fang_heart" | "fang_ring"
  | "fang_roar" | "fang_stomp" | "fang_growl" | "fang_heartbeat" | "fang_boss" | "fang_boss_hit" | "fang_boss_down" | "fang_beam" | "fang_slam" | "fang_rocks" | "fang_bolt" | "fang_wave"
  | "fang_summon" | "fang_screech" | "fang_leg" | "fang_shrine" | "fang_stage_clear" | "fang_ouch" | "fang_heart_lost" | "fang_caught" | "fang_revive" | "fang_tick" | "fang_bonus"
  | "fang_near" | "fang_combo" | "fang_world"
  // Brinefire Corsairs: Pirate Ship Battle (scripts/gen_brine_audio.py)
  | "brine_tap" | "brine_open" | "brine_buy" | "brine_equip" | "brine_upgrade" | "brine_start" | "brine_whoosh" | "brine_coin" | "brine_sail" | "brine_creak" | "brine_bow" | "brine_boost"
  | "brine_hurt" | "brine_heal" | "brine_heart" | "brine_power" | "brine_shield" | "brine_chest" | "brine_barrel" | "brine_bottle" | "brine_crew_up" | "brine_cannon" | "brine_cannon_chain"
  | "brine_cannon_grape" | "brine_cannon_fire" | "brine_cannon_frost" | "brine_cannon_bomb" | "brine_cannon_thunder" | "brine_cannon_star" | "brine_foe_cannon" | "brine_mortar_fire"
  | "brine_whistle" | "brine_splash" | "brine_big_splash" | "brine_hit_wood" | "brine_hit_big" | "brine_burn" | "brine_freeze" | "brine_zap" | "brine_keg" | "brine_keg_boom"
  | "brine_barrels" | "brine_mortar" | "brine_chainstorm" | "brine_thunder" | "brine_whirl" | "brine_sink" | "brine_explode" | "brine_ram" | "brine_foe_horn" | "brine_bell"
  | "brine_fort_fire" | "brine_tower_hit" | "brine_tower_fall" | "brine_haul" | "brine_mark_tick" | "brine_merchant_hit" | "brine_merchant_saved" | "brine_storm_wind"
  | "brine_thunder_clap" | "brine_gull" | "brine_boss_intro" | "brine_boss_roar" | "brine_boss_hit" | "brine_boss_burst" | "brine_boss_spit" | "brine_boss_frost" | "brine_boss_lava"
  | "brine_boss_phase" | "brine_boss_down" | "brine_ghost_fade" | "brine_tentacle" | "brine_leg_start" | "brine_leg_clear" | "brine_stage_clear" | "brine_level" | "brine_warn"
  | "brine_tick" | "brine_combo" | "brine_hint" | "brine_fail" | "brine_checkpoint"
  // Umbra Legion: Shadow Army (scripts/gen_umbra_audio.py)
  | "umbra_tap" | "umbra_open" | "umbra_buy" | "umbra_equip" | "umbra_upgrade" | "umbra_start" | "umbra_whoosh" | "umbra_coin" | "umbra_step" | "umbra_dash" | "umbra_hurt" | "umbra_heal"
  | "umbra_heart" | "umbra_power" | "umbra_shield" | "umbra_chest" | "umbra_gem" | "umbra_swing" | "umbra_swing_heavy" | "umbra_slash_hit" | "umbra_heavy_hit" | "umbra_spin" | "umbra_slam"
  | "umbra_crit" | "umbra_burst" | "umbra_xbow" | "umbra_staff" | "umbra_rune" | "umbra_cannon" | "umbra_storm" | "umbra_repeat" | "umbra_dragon" | "umbra_eclipse" | "umbra_bolt_hit"
  | "umbra_zap" | "umbra_throw" | "umbra_bomb_soul" | "umbra_bomb_fire" | "umbra_bomb_frost" | "umbra_bomb_thunder" | "umbra_bomb_hole" | "umbra_bomb_meteor" | "umbra_burn"
  | "umbra_freeze" | "umbra_arise" | "umbra_rise" | "umbra_soul" | "umbra_shadow_hit" | "umbra_shadow_die" | "umbra_army_full" | "umbra_grunt_die" | "umbra_brute_die" | "umbra_giant_die"
  | "umbra_rider_die" | "umbra_mage_cast" | "umbra_arrow" | "umbra_arrow_hit" | "umbra_giant_stomp" | "umbra_wolf" | "umbra_war_cry" | "umbra_horn" | "umbra_drums" | "umbra_banner"
  | "umbra_cage_open" | "umbra_freed" | "umbra_tower_hit" | "umbra_tower_fall" | "umbra_cart" | "umbra_hold_tick" | "umbra_checkpoint" | "umbra_boss_intro" | "umbra_boss_roar"
  | "umbra_boss_hit" | "umbra_boss_slam" | "umbra_boss_fire" | "umbra_boss_phase" | "umbra_boss_down" | "umbra_leg_start" | "umbra_leg_clear" | "umbra_stage_clear" | "umbra_level"
  | "umbra_warn" | "umbra_tick" | "umbra_combo" | "umbra_hint" | "umbra_fail"
  // Grinjack: Backrooms Chase (scripts/gen_grin_audio.py)
  | "grin_tap" | "grin_open" | "grin_buy" | "grin_equip" | "grin_upgrade" | "grin_start" | "grin_whoosh" | "grin_coin" | "grin_step" | "grin_step_hard" | "grin_step_water" | "grin_breath"
  | "grin_hurt" | "grin_heal" | "grin_battery" | "grin_heart" | "grin_power" | "grin_shield" | "grin_magnet" | "grin_ghost" | "grin_radar" | "grin_double" | "grin_stop" | "grin_crate"
  | "grin_fragment" | "grin_fragment_all" | "grin_fuse" | "grin_power_on" | "grin_cage_open" | "grin_rescued" | "grin_checkpoint" | "grin_exit_open" | "grin_exit_enter" | "grin_elevator"
  | "grin_ding" | "grin_caught" | "grin_respawn" | "grin_low_battery" | "grin_empty" | "grin_flash" | "grin_strobe" | "grin_beam" | "grin_prism" | "grin_arc" | "grin_flare" | "grin_laser"
  | "grin_sun" | "grin_hit" | "grin_pop" | "grin_boom" | "grin_boom_big" | "grin_throw" | "grin_flashbang" | "grin_glow" | "grin_decoy" | "grin_freeze" | "grin_ward" | "grin_nova" | "grin_hound"
  | "grin_bite" | "grin_moth" | "grin_balloon" | "grin_balloon_pop" | "grin_smiler" | "grin_crawler" | "grin_mannequin" | "grin_boing" | "grin_crank" | "grin_laugh" | "grin_spot" | "grin_jingle"
  | "grin_stun" | "grin_roar" | "grin_heartbeat" | "grin_boss_intro" | "grin_boss_slam" | "grin_boss_throw" | "grin_boss_hit" | "grin_boss_phase" | "grin_boss_down" | "grin_floor_start"
  | "grin_floor_clear" | "grin_stage_clear" | "grin_level" | "grin_warn" | "grin_tick" | "grin_combo" | "grin_hint"
  // Ribbon Rush (scripts/gen_ribbon_audio.py)
  | "ribbon_tap" | "ribbon_open" | "ribbon_buy" | "ribbon_equip" | "ribbon_upgrade" | "ribbon_start" | "ribbon_whoosh" | "ribbon_light" | "ribbon_go" | "ribbon_checkpoint" | "ribbon_split_good" | "ribbon_finish"
  | "ribbon_medal_gold" | "ribbon_medal_silver" | "ribbon_medal_bronze" | "ribbon_record" | "ribbon_pass" | "ribbon_boost" | "ribbon_nitro" | "ribbon_jump" | "ribbon_land" | "ribbon_land_big" | "ribbon_scrape" | "ribbon_bump"
  | "ribbon_skid" | "ribbon_crash" | "ribbon_fall" | "ribbon_respawn" | "ribbon_loop" | "ribbon_coin" | "ribbon_heart" | "ribbon_power" | "ribbon_shield" | "ribbon_magnet" | "ribbon_slowmo" | "ribbon_ghost"
  | "ribbon_double" | "ribbon_overdrive" | "ribbon_repair" | "ribbon_ammo" | "ribbon_crate" | "ribbon_blaster" | "ribbon_twin" | "ribbon_scatter" | "ribbon_rail" | "ribbon_homing" | "ribbon_arc" | "ribbon_frost"
  | "ribbon_plasma" | "ribbon_hit" | "ribbon_hit_metal" | "ribbon_boom" | "ribbon_boom_big" | "ribbon_shield_hit" | "ribbon_drone" | "ribbon_zap_enemy" | "ribbon_turret" | "ribbon_mine" | "ribbon_laser_gate" | "ribbon_block"
  | "ribbon_missile" | "ribbon_alarm" | "ribbon_spike" | "ribbon_oil" | "ribbon_emp" | "ribbon_cluster" | "ribbon_shock" | "ribbon_jet" | "ribbon_whistle" | "ribbon_boss" | "ribbon_boss_hit" | "ribbon_boss_down"
  | "ribbon_stomp" | "ribbon_cannon" | "ribbon_rotor" | "ribbon_laser_big" | "ribbon_heat_start" | "ribbon_heat_clear" | "ribbon_stage_clear" | "ribbon_world" | "ribbon_eliminated" | "ribbon_out" | "ribbon_warn" | "ribbon_tick"
  | "ribbon_combo" | "ribbon_stunt" | "ribbon_crowd"
  | "thunder_tap" | "thunder_open" | "thunder_buy" | "thunder_equip" | "thunder_upgrade" | "thunder_start" | "thunder_step" | "thunder_jump" | "thunder_double" | "thunder_land" | "thunder_punch" | "thunder_punch_hit" | "thunder_slam" | "thunder_roar" | "thunder_beat" | "thunder_grab"
  | "thunder_throw" | "thunder_hurt" | "thunder_die" | "thunder_respawn" | "thunder_climb" | "thunder_crack" | "thunder_crumble" | "thunder_collapse" | "thunder_collapse_big" | "thunder_glass" | "thunder_car_crush" | "thunder_car_hit" | "thunder_car_boom" | "thunder_debris" | "thunder_bolt" | "thunder_rocket"
  | "thunder_lob" | "thunder_chain" | "thunder_beam" | "thunder_gatling" | "thunder_nova" | "thunder_zap" | "thunder_dry" | "thunder_boom" | "thunder_boom_big" | "thunder_frost" | "thunder_storm_keg" | "thunder_sticky" | "thunder_vortex" | "thunder_cluster" | "thunder_e_gun" | "thunder_e_rocket"
  | "thunder_e_cannon" | "thunder_e_shell" | "thunder_e_jet" | "thunder_e_drone" | "thunder_e_mech" | "thunder_robot_die" | "thunder_turret" | "thunder_alarm" | "thunder_horn" | "thunder_boss" | "thunder_boss_roar" | "thunder_boss_hit" | "thunder_boss_down" | "thunder_missile" | "thunder_laser_charge" | "thunder_laser"
  | "thunder_stomp" | "thunder_charge" | "thunder_summon" | "thunder_warn" | "thunder_shield_hit" | "thunder_coin" | "thunder_coins" | "thunder_gem" | "thunder_heart" | "thunder_banana" | "thunder_power" | "thunder_cell" | "thunder_crate" | "thunder_check" | "thunder_sector" | "thunder_gate"
  | "thunder_crown" | "thunder_stage_clear" | "thunder_world" | "thunder_combo" | "thunder_slowmo" | "thunder_rage"
  | "vault_tap" | "vault_open" | "vault_buy" | "vault_equip" | "vault_upgrade" | "vault_start" | "vault_blip" | "vault_pulse" | "vault_scatter" | "vault_bolt" | "vault_brick" | "vault_nova" | "vault_rail" | "vault_ember" | "vault_volt" | "vault_cube"
  | "vault_prism" | "vault_gloop" | "vault_reload" | "vault_empty" | "vault_swap" | "vault_hit" | "vault_head" | "vault_kill" | "vault_clank" | "vault_crit" | "vault_throw" | "vault_boom" | "vault_boom_big" | "vault_frost" | "vault_shock" | "vault_void"
  | "vault_sticky" | "vault_step" | "vault_jump" | "vault_double" | "vault_land" | "vault_slide" | "vault_pad" | "vault_ring" | "vault_crumble" | "vault_zap" | "vault_fall" | "vault_hurt" | "vault_heal" | "vault_die" | "vault_respawn" | "vault_shield"
  | "vault_dash" | "vault_e_bolt" | "vault_e_charge" | "vault_e_laser" | "vault_e_lob" | "vault_e_slash" | "vault_hiss" | "vault_stomp" | "vault_patch" | "vault_spawn" | "vault_pop" | "vault_boss" | "vault_roar" | "vault_boss_hit" | "vault_boss_down" | "vault_slam"
  | "vault_sweep" | "vault_missile" | "vault_ringblast" | "vault_charge" | "vault_nova_charge" | "vault_nova_blast" | "vault_meteor" | "vault_summon" | "vault_enrage" | "vault_coin" | "vault_coins" | "vault_gem" | "vault_heart" | "vault_ammo" | "vault_medkit" | "vault_power"
  | "vault_gun" | "vault_crate" | "vault_check" | "vault_sector" | "vault_wave" | "vault_gate" | "vault_stage_clear" | "vault_core_hit" | "vault_alarm" | "vault_warn" | "vault_slowmo" | "vault_combo" | "vault_world"
  // Stormblade Royale (scripts/gen_blade_audio.py)
  | "blade_swing" | "blade_swing_heavy" | "blade_swing_fast" | "blade_hit" | "blade_hit_heavy" | "blade_crit" | "blade_clang" | "blade_charge" | "blade_dash" | "blade_block"
  | "blade_shot" | "blade_bolt" | "blade_blunder" | "blade_magic" | "blade_fireball" | "blade_cannon" | "blade_arc" | "blade_nova" | "blade_blink" | "blade_slam"
  | "blade_javelin" | "blade_storm" | "blade_barrage" | "blade_whirl" | "blade_aegis" | "blade_clones" | "blade_grenade" | "blade_freeze" | "blade_rift" | "blade_throw"
  | "blade_boom" | "blade_boom_big" | "blade_frost" | "blade_thunder" | "blade_poison" | "blade_holy" | "blade_step" | "blade_hurt" | "blade_down" | "blade_revive"
  | "blade_levelup" | "blade_growl" | "blade_screech" | "blade_bones" | "blade_squish" | "blade_howl" | "blade_rival_down" | "blade_crowd" | "blade_storm_wind" | "blade_chest"
  | "blade_coin" | "blade_gem" | "blade_potion" | "blade_power" | "blade_life" | "blade_crown" | "blade_obelisk" | "blade_obelisk_fall" | "blade_spawn" | "blade_roar"
  | "blade_boss_slam" | "blade_warn" | "blade_round" | "blade_round_clear" | "blade_stage_clear" | "blade_victory" | "blade_portal" | "blade_start" | "blade_fail" | "blade_boss"
  | "blade_tap" | "blade_open" | "blade_buy" | "blade_upgrade" | "blade_equip" | "blade_whoosh" | "blade_combo"
  // Throttle Isles (scripts/gen_isles_audio.py)
  | "isles_jump" | "isles_land" | "isles_landHard" | "isles_perfect" | "isles_trick" | "isles_crash" | "isles_fall" | "isles_respawn" | "isles_skid" | "isles_bounce" | "isles_boostPad" | "isles_crumble"
  | "isles_creak" | "isles_coin" | "isles_star" | "isles_fuel" | "isles_nitro" | "isles_nitroPick" | "isles_shield" | "isles_magnet" | "isles_empty" | "isles_warn" | "isles_cannon" | "isles_boom"
  | "isles_bossRoar" | "isles_bossHit" | "isles_bossDown" | "isles_bossSwoop" | "isles_hammer" | "isles_piston" | "isles_sweeper" | "isles_laser" | "isles_fan" | "isles_fire" | "isles_barrel" | "isles_rock"
  | "isles_checkpoint" | "isles_gate" | "isles_gateFail" | "isles_stageStart" | "isles_stageClear" | "isles_go" | "isles_combo" | "isles_tap" | "isles_open" | "isles_buy" | "isles_upgrade" | "isles_equip"
  | "isles_ambWind" | "isles_ambBirds" | "isles_ambGulls" | "isles_ambCrickets" | "isles_ambCity" | "isles_ambLava" | "isles_ambChimes" | "isles_ambJungle" | "isles_ambOwl" | "isles_ambThunder" | "isles_ambHum" | "isles_ambDesert"
  | "isles_ambIce" | "isles_ambMusic"
  // Emberwood Nights (scripts/gen_nights_audio.py)
  | "nights_pistol" | "nights_smg" | "nights_shotgun" | "nights_rifle" | "nights_twins" | "nights_lmg" | "nights_launcher" | "nights_arc" | "nights_frost" | "nights_flame" | "nights_rail" | "nights_plasma"
  | "nights_minigun" | "nights_rocket" | "nights_laser" | "nights_doom" | "nights_swap" | "nights_throw" | "nights_bounce" | "nights_boom" | "nights_boomBig" | "nights_boomHuge" | "nights_fire" | "nights_freeze"
  | "nights_shock" | "nights_vortex" | "nights_turret" | "nights_hit" | "nights_head" | "nights_armor" | "nights_cover" | "nights_splat" | "nights_gib" | "nights_nestHit" | "nights_groanA" | "nights_groanB"
  | "nights_groanC" | "nights_growl" | "nights_scream" | "nights_spit" | "nights_acid" | "nights_leap" | "nights_brute" | "nights_tank" | "nights_pop" | "nights_claw" | "nights_crawl" | "nights_bossRoar"
  | "nights_bossSlam" | "nights_bossStep" | "nights_bossCharge" | "nights_hurt" | "nights_hurtBig" | "nights_heal" | "nights_jump" | "nights_land" | "nights_dash" | "nights_slam" | "nights_ready" | "nights_down"
  | "nights_respawn" | "nights_step" | "nights_coin" | "nights_heart" | "nights_power" | "nights_crate" | "nights_nuke" | "nights_x2" | "nights_shield" | "nights_genStart" | "nights_genOn" | "nights_nestPop"
  | "nights_beacon" | "nights_free" | "nights_safe" | "nights_grab" | "nights_alarm" | "nights_objDown" | "nights_capture" | "nights_waveHorn" | "nights_waveClear" | "nights_phaseClear" | "nights_stageStart" | "nights_stageClear"
  | "nights_elite" | "nights_bossIntro" | "nights_tick" | "nights_go" | "nights_tap" | "nights_open" | "nights_buy" | "nights_upgrade" | "nights_equip" | "nights_fireFeed" | "nights_fireHit" | "nights_fireCrackle"
  | "nights_fireLow" | "nights_fireOut" | "nights_fireRoar" | "nights_chop" | "nights_treeFall" | "nights_logPick" | "nights_nightfall" | "nights_dawn" | "nights_engine" | "nights_rev" | "nights_skid" | "nights_crash"
  | "nights_carBoom" | "nights_horn" | "nights_ride" | "nights_howl" | "nights_cubFree" | "nights_cubSafe" | "nights_wind" | "nights_rain" | "nights_gulls" | "nights_crickets" | "nights_city" | "nights_organ"
  | "nights_owl" | "nights_desert" | "nights_ice" | "nights_machines" | "nights_chimes" | "nights_frogs" | "nights_siren" | "nights_crows" | "nights_lava" | "nights_drip" | "nights_hum" | "nights_radio"
  // Last Block Standing (scripts/gen_stand_audio.py)
  | "stand_pistol" | "stand_smg" | "stand_shotgun" | "stand_rifle" | "stand_twins" | "stand_lmg" | "stand_launcher" | "stand_arc" | "stand_frost" | "stand_flame" | "stand_rail" | "stand_plasma"
  | "stand_minigun" | "stand_rocket" | "stand_laser" | "stand_doom" | "stand_swap" | "stand_throw" | "stand_bounce" | "stand_boom" | "stand_boomBig" | "stand_boomHuge" | "stand_fire" | "stand_freeze"
  | "stand_shock" | "stand_vortex" | "stand_turret" | "stand_hit" | "stand_head" | "stand_armor" | "stand_cover" | "stand_splat" | "stand_gib" | "stand_nestHit" | "stand_groanA" | "stand_groanB"
  | "stand_groanC" | "stand_growl" | "stand_scream" | "stand_spit" | "stand_acid" | "stand_leap" | "stand_brute" | "stand_tank" | "stand_pop" | "stand_claw" | "stand_crawl" | "stand_bossRoar"
  | "stand_bossSlam" | "stand_bossStep" | "stand_bossCharge" | "stand_hurt" | "stand_hurtBig" | "stand_heal" | "stand_jump" | "stand_land" | "stand_dash" | "stand_slam" | "stand_ready" | "stand_down"
  | "stand_respawn" | "stand_step" | "stand_coin" | "stand_heart" | "stand_power" | "stand_crate" | "stand_nuke" | "stand_x2" | "stand_shield" | "stand_genStart" | "stand_genOn" | "stand_nestPop"
  | "stand_beacon" | "stand_free" | "stand_safe" | "stand_grab" | "stand_alarm" | "stand_objDown" | "stand_capture" | "stand_waveHorn" | "stand_waveClear" | "stand_phaseClear" | "stand_stageStart" | "stand_stageClear"
  | "stand_elite" | "stand_bossIntro" | "stand_tick" | "stand_go" | "stand_tap" | "stand_open" | "stand_buy" | "stand_upgrade" | "stand_equip" | "stand_wind" | "stand_rain" | "stand_gulls"
  | "stand_crickets" | "stand_city" | "stand_organ" | "stand_owl" | "stand_desert" | "stand_ice" | "stand_machines" | "stand_chimes" | "stand_frogs" | "stand_siren" | "stand_crows" | "stand_lava"
  | "stand_drip" | "stand_hum" | "stand_radio"
  // Stickman Neonstrike (scripts/gen_stick_audio.py)
  | "stick_swing" | "stick_swing_heavy" | "stick_slash_hit" | "stick_slash_crit" | "stick_clang" | "stick_deflect" | "stick_gun_blaster" | "stick_gun_smg" | "stick_gun_shotgun" | "stick_gun_rail"
  | "stick_gun_minigun" | "stick_gun_rocket" | "stick_gun_laser" | "stick_gun_tesla" | "stick_grenade" | "stick_cluster" | "stick_emp" | "stick_orbital" | "stick_blackhole" | "stick_clones"
  | "stick_boom" | "stick_boom_big" | "stick_jump" | "stick_land" | "stick_dash" | "stick_step" | "stick_hurt" | "stick_punch" | "stick_kick" | "stick_thud"
  | "stick_glitch" | "stick_enemy_shot" | "stick_sniper_lock" | "stick_sniper_shot" | "stick_drone" | "stick_jet" | "stick_throw" | "stick_slam" | "stick_roar" | "stick_laser_wall"
  | "stick_cage" | "stick_pylon" | "stick_core_alarm" | "stick_gem" | "stick_life" | "stick_medkit" | "stick_power" | "stick_zone" | "stick_zone_clear" | "stick_stage_clear"
  | "stick_portal" | "stick_fail" | "stick_start" | "stick_boss" | "stick_warn" | "stick_combo" | "stick_tap" | "stick_open" | "stick_buy" | "stick_upgrade"
  | "stick_equip" | "stick_whoosh"
  // Stickman Cube Hunter (scripts/gen_hunt_audio.py)
  | "hunt_gun_pistol" | "hunt_gun_smg" | "hunt_gun_shotgun" | "hunt_gun_rifle" | "hunt_gun_minigun" | "hunt_gun_sniper" | "hunt_gun_rocket" | "hunt_gun_laser" | "hunt_gun_flamer" | "hunt_gun_tesla"
  | "hunt_gun_plasma" | "hunt_reload" | "hunt_empty" | "hunt_throw" | "hunt_boom" | "hunt_boom_big" | "hunt_freeze" | "hunt_meteor" | "hunt_turret" | "hunt_fuse"
  | "hunt_jump" | "hunt_jet" | "hunt_land" | "hunt_step" | "hunt_hurt" | "hunt_down" | "hunt_revive" | "hunt_hit" | "hunt_squish" | "hunt_crunch"
  | "hunt_pop" | "hunt_growl" | "hunt_bat" | "hunt_hiss" | "hunt_bolt" | "hunt_fireball" | "hunt_roar" | "hunt_slam" | "hunt_stomp" | "hunt_spawn"
  | "hunt_shatter" | "hunt_teleport" | "hunt_web" | "hunt_clack" | "hunt_coin" | "hunt_coin_big" | "hunt_relic" | "hunt_life" | "hunt_medkit" | "hunt_power"
  | "hunt_chest" | "hunt_cage" | "hunt_cheer" | "hunt_beacon" | "hunt_beacon_done" | "hunt_gate" | "hunt_tower" | "hunt_splash" | "hunt_sizzle" | "hunt_zone"
  | "hunt_zone_clear" | "hunt_stage_clear" | "hunt_portal" | "hunt_start" | "hunt_fail" | "hunt_boss" | "hunt_warn" | "hunt_combo" | "hunt_tap" | "hunt_open"
  | "hunt_buy" | "hunt_upgrade" | "hunt_equip" | "hunt_whoosh"
  // Rumble Rally (scripts/gen_rumble_audio.py)
  | "rumble_coin" | "rumble_coinBig" | "rumble_gem" | "rumble_fuel" | "rumble_heart" | "rumble_power" | "rumble_nitro" | "rumble_shield" | "rumble_magnet"
  | "rumble_rocketPick" | "rumble_launch" | "rumble_blast" | "rumble_hit" | "rumble_ram" | "rumble_shieldHit" | "rumble_land" | "rumble_landHard"
  | "rumble_crash" | "rumble_checkpoint" | "rumble_overtake" | "rumble_passed" | "rumble_light" | "rumble_go" | "rumble_finish" | "rumble_win"
  | "rumble_podium" | "rumble_lose" | "rumble_lifeLost" | "rumble_lowFuel" | "rumble_sputter" | "rumble_horn" | "rumble_crowd" | "rumble_cheer"
  | "rumble_tap" | "rumble_open" | "rumble_upgrade" | "rumble_buy" | "rumble_whoosh" | "rumble_splash" | "rumble_mud" | "rumble_flap" | "rumble_rustle"
  | "rumble_worldClear" | "rumble_gust" | "rumble_gull" | "rumble_crow" | "rumble_birdA" | "rumble_birdB" | "rumble_parrot" | "rumble_wave"
  | "rumble_machine" | "rumble_shiphorn" | "rumble_drip" | "rumble_thunder" | "rumble_chime" | "rumble_radio" | "rumble_lava" | "rumble_bell"
  // Gizmo Drive (scripts/gen_gizmo_audio.py)
  | "gizmo_coin" | "gizmo_star" | "gizmo_fuel" | "gizmo_heart" | "gizmo_power" | "gizmo_turbo" | "gizmo_shield" | "gizmo_shieldPop" | "gizmo_magnet"
  | "gizmo_float" | "gizmo_grip" | "gizmo_land" | "gizmo_landHard" | "gizmo_bump" | "gizmo_crash" | "gizmo_splash" | "gizmo_checkpoint" | "gizmo_finish"
  | "gizmo_go" | "gizmo_beep" | "gizmo_flip" | "gizmo_bigAir" | "gizmo_lowFuel" | "gizmo_sputter" | "gizmo_lifeLost" | "gizmo_gameOver" | "gizmo_worldClear"
  | "gizmo_tap" | "gizmo_open" | "gizmo_buy" | "gizmo_whoosh" | "gizmo_button" | "gizmo_gate" | "gizmo_spring" | "gizmo_crate" | "gizmo_creak"
  | "gizmo_crumble" | "gizmo_clank" | "gizmo_loop" | "gizmo_swoosh" | "gizmo_stamp" | "gizmo_newGizmo" | "gizmo_amb_chime" | "gizmo_amb_whistle" | "gizmo_amb_cuckoo"
  | "gizmo_amb_bubble" | "gizmo_amb_pop" | "gizmo_amb_jackhammer" | "gizmo_amb_reverse" | "gizmo_amb_clank" | "gizmo_amb_gust" | "gizmo_amb_bird" | "gizmo_amb_zap" | "gizmo_amb_blip"
  | "gizmo_amb_crack" | "gizmo_amb_howl" | "gizmo_amb_creak" | "gizmo_amb_crow" | "gizmo_amb_owl" | "gizmo_amb_frog" | "gizmo_amb_whale" | "gizmo_amb_tick" | "gizmo_amb_steam"
  | "gizmo_amb_bell" | "gizmo_amb_ghost" | "gizmo_amb_bat" | "gizmo_amb_radio" | "gizmo_amb_airlock"
  // Wake Racers (scripts/gen_wake_audio.py)
  | "wake_coin" | "wake_heart" | "wake_fuel" | "wake_box" | "wake_power" | "wake_turbo" | "wake_shield" | "wake_shieldPop" | "wake_magnet" | "wake_wave"
  | "wake_ghost" | "wake_hop" | "wake_freeze" | "wake_splash" | "wake_splashBig" | "wake_land" | "wake_jump" | "wake_hit" | "wake_bump" | "wake_wall"
  | "wake_mine" | "wake_smash" | "wake_pad" | "wake_nitro" | "wake_checkpoint" | "wake_timeAdd" | "wake_knockout" | "wake_finish" | "wake_lose" | "wake_go"
  | "wake_beep" | "wake_overtake" | "wake_nearMiss" | "wake_lowFuel" | "wake_horn" | "wake_tap" | "wake_open" | "wake_buy" | "wake_whoosh" | "wake_wreck"
  | "wake_docked" | "wake_cheer" | "wake_star" | "wake_unlock" | "wake_amb_gull" | "wake_amb_surf" | "wake_amb_parrot" | "wake_amb_whale" | "wake_amb_hawk" | "wake_amb_wind"
  | "wake_amb_horn" | "wake_amb_bell" | "wake_amb_ice" | "wake_amb_frog" | "wake_amb_chime" | "wake_amb_lava" | "wake_amb_thunder" | "wake_amb_drip" | "wake_amb_synth" | "wake_amb_monkey"
  | "wake_amb_crowd"
  // Melon Merge Fiesta pack (scripts/gen_melon_audio.py)
  | "melon_aim" | "melon_drop" | "melon_tap" | "melon_merge" | "melon_combo" | "melon_crack" | "melon_smash" | "melon_thaw" | "melon_hammer"
  | "melon_bomb" | "melon_shake" | "melon_undo" | "melon_clear" | "melon_star" | "melon_room" | "melon_lose" | "melon_open"
  // Arrow Unveil pack (scripts/gen_unveil_audio.py)
  | "unveil_tap" | "unveil_slide" | "unveil_exit" | "unveil_bump" | "unveil_heart" | "unveil_reveal" | "unveil_hint" | "unveil_erase"
  | "unveil_clear" | "unveil_star" | "unveil_gallery" | "unveil_lose" | "unveil_open"
  // Noodle Pups pack (scripts/gen_pups_audio.py)
  | "pups_tap" | "pups_run" | "pups_out" | "pups_bump" | "pups_bone" | "pups_bark" | "pups_hint" | "pups_treat"
  | "pups_clear" | "pups_star" | "pups_park" | "pups_lose" | "pups_open"
  // Plank Panic pack (scripts/gen_plank_audio.py)
  | "plank_tap" | "plank_lift" | "plank_screw" | "plank_swing" | "plank_fall" | "plank_denied" | "plank_clink"
  | "plank_hint" | "plank_undo" | "plank_clear" | "plank_star" | "plank_shop" | "plank_lose" | "plank_open"
  // Slide Splash pack (scripts/gen_splash_audio.py)
  | "splash_slide" | "splash_stop" | "splash_paint" | "splash_pop" | "splash_shield" | "splash_bump" | "splash_hint"
  | "splash_undo" | "splash_clear" | "splash_star" | "splash_world" | "splash_lose" | "splash_open"
  // Rope Loop pack (scripts/gen_rope_audio.py)
  | "rope_pick" | "rope_drop" | "rope_wind" | "rope_done" | "rope_denied" | "rope_hint" | "rope_undo"
  | "rope_spool" | "rope_clear" | "rope_star" | "rope_world" | "rope_lose" | "rope_open"
  // Band Bend pack (scripts/gen_band_audio.py)
  | "band_grab" | "band_stretch" | "band_snap" | "band_release" | "band_denied" | "band_hint" | "band_undo"
  | "band_peek" | "band_clear" | "band_star" | "band_world" | "band_lose" | "band_open"
  // Neon Tac Duel pack (scripts/gen_tac_audio.py)
  | "tac_place" | "tac_drop" | "tac_rival" | "tac_vanish" | "tac_line" | "tac_denied" | "tac_hint" | "tac_undo"
  | "tac_win" | "tac_lose" | "tac_draw" | "tac_star" | "tac_world" | "tac_open"
  // Bead Rush pack (scripts/gen_bead_audio.py)
  | "bead_orb" | "bead_minus" | "bead_bite" | "bead_break" | "bead_bump" | "bead_up" | "bead_down" | "bead_shield"
  | "bead_lose" | "bead_win" | "bead_star" | "bead_world" | "bead_open"
  // Wiggle Way pack (scripts/gen_wiggle_audio.py)
  | "wiggle_step" | "wiggle_land" | "wiggle_eat" | "wiggle_plum" | "wiggle_die" | "wiggle_portal" | "wiggle_bump"
  | "wiggle_hint" | "wiggle_undo" | "wiggle_win" | "wiggle_star" | "wiggle_world" | "wiggle_open"
  // Skyrift Gems pack (scripts/gen_skyrift_audio.py)
  | "skyrift_swap" | "skyrift_bad" | "skyrift_match" | "skyrift_make" | "skyrift_line" | "skyrift_bomb" | "skyrift_prism"
  | "skyrift_ice" | "skyrift_rock" | "skyrift_chest" | "skyrift_land" | "skyrift_shuffle" | "skyrift_hammer" | "skyrift_turn"
  | "skyrift_win" | "skyrift_lose" | "skyrift_star" | "skyrift_world" | "skyrift_open"
  // Flutter Pairs pack (scripts/gen_flutter_audio.py)
  | "flutter_hop" | "flutter_land" | "flutter_pop" | "flutter_flap" | "flutter_topple" | "flutter_erase" | "flutter_belt"
  | "flutter_select" | "flutter_swap" | "flutter_deny" | "flutter_hint" | "flutter_undo" | "flutter_win" | "flutter_lose"
  | "flutter_star" | "flutter_world" | "flutter_open"
  // Blade Harvest pack (scripts/gen_harvest_audio.py)
  | "harvest_whoosh" | "harvest_slice" | "harvest_splat" | "harvest_toss" | "harvest_bomb" | "harvest_fuse" | "harvest_frost"
  | "harvest_frenzy" | "harvest_gold" | "harvest_combo" | "harvest_win" | "harvest_lose" | "harvest_star" | "harvest_world"
  | "harvest_open"
  // Chop Hop pack (scripts/gen_chop_audio.py)
  | "chop_flip" | "chop_air" | "chop_slice" | "chop_stick" | "chop_clank" | "chop_spike" | "chop_fall" | "chop_pad"
  | "chop_line" | "chop_cash" | "chop_win" | "chop_lose" | "chop_star" | "chop_world" | "chop_open" | "chop_buy"
  // Gin Rummy Lounge pack (scripts/gen_gin_audio.py)
  | "gin_shuffle" | "gin_deal" | "gin_flip" | "gin_pick" | "gin_slide" | "gin_drop" | "gin_snap" | "gin_knock" | "gin_gin" | "gin_biggin"
  | "gin_undercut" | "gin_win" | "gin_lose" | "gin_match" | "gin_matchlose" | "gin_click" | "gin_coin" | "gin_deny" | "gin_hint" | "gin_select"
  | "gin_turn" | "gin_dead" | "gin_layoff"
  // Silkweb Spider Solitaire pack (scripts/gen_spider_audio.py)
  | "spider_pick" | "spider_place" | "spider_flip" | "spider_deal" | "spider_run" | "spider_win" | "spider_undo" | "spider_hint" | "spider_deny"
  | "spider_click" | "spider_coin" | "spider_shuffle" | "spider_select" | "spider_stock"
  // Twinkle Tap pack (scripts/gen_twinkle_audio.py)
  | "twinkle_tap" | "twinkle_gold" | "twinkle_planet" | "twinkle_meteor" | "twinkle_laser" | "twinkle_boss" | "twinkle_bossbreak"
  | "twinkle_zip" | "twinkle_warp" | "twinkle_rain" | "twinkle_chain" | "twinkle_over" | "twinkle_storm" | "twinkle_buy" | "twinkle_clear"
  | "twinkle_fail" | "twinkle_galaxy" | "twinkle_combo" | "twinkle_open"
  // Spades Night pack (scripts/gen_spades_audio.py)
  | "spades_shuffle" | "spades_deal" | "spades_pick" | "spades_play" | "spades_trump" | "spades_broken" | "spades_collect" | "spades_bid"
  | "spades_nil" | "spades_nilmade" | "spades_nilfail" | "spades_made" | "spades_set" | "spades_bagpen" | "spades_win" | "spades_lose"
  | "spades_match" | "spades_matchlose" | "spades_click" | "spades_coin" | "spades_deny" | "spades_hint" | "spades_select" | "spades_turn"
  | "spades_swap"
  // Bubble Siege pack (scripts/gen_siege_audio.py)
  | "siege_shoot" | "siege_place" | "siege_pop" | "siege_drop" | "siege_star" | "siege_bomb" | "siege_wave" | "siege_swap"
  | "siege_rainbow" | "siege_blast" | "siege_warn" | "siege_win" | "siege_lose" | "siege_open" | "siege_combo"
  // Wobble Wheels pack (scripts/gen_wobble_audio.py)
  | "wobble_land" | "wobble_bounce" | "wobble_boost" | "wobble_crash" | "wobble_coin" | "wobble_checkpoint" | "wobble_finish"
  | "wobble_respawn" | "wobble_win" | "wobble_star" | "wobble_world" | "wobble_open" | "wobble_buy" | "wobble_go"
  // Neon Ace Hold'em pack (scripts/gen_holdem_audio.py)
  | "holdem_shuffle" | "holdem_deal" | "holdem_flip" | "holdem_fold" | "holdem_check" | "holdem_chip" | "holdem_bet" | "holdem_allin"
  | "holdem_collect" | "holdem_win" | "holdem_bigwin" | "holdem_lose" | "holdem_turn" | "holdem_blinds" | "holdem_bust" | "holdem_champion"
  | "holdem_out" | "holdem_click" | "holdem_coin" | "holdem_deny" | "holdem_hint" | "holdem_select" | "holdem_slide";

/** "a:<arcade sfx>" or "v:<character>_<mood>" (file: /audio/arcade/voice_<x>.mp3) */
export type Sound = SfxName | `a:${ArcadeSfx}` | `v:${string}`;

export type MusicName =
  | "playful" | "think" | "shuffle_easy" | "shuffle_medium" | "shuffle_hard" | "tension" | "celebrate" | "replay"
  | `a:${string}`;

export interface SfxOptions { gain?: number; pan?: number; rate?: number; delay?: number; duck?: boolean; reverb?: number }

const BASE = "/audio/";
const MUSIC_META: Record<string, { loop: number; gain?: number }> = {
  playful: { loop: 17.142857 },
  think: { loop: 18.461538 },
  shuffle_easy: { loop: 15 },
  shuffle_medium: { loop: 13.241379 },
  shuffle_hard: { loop: 11.851852 },
  tension: { loop: 10.666667 },
  celebrate: { loop: 7.741935 },
  replay: { loop: 20.869565 },
  "a:fish_calm": { loop: 20 },
  "a:fish_action": { loop: 16.99115 },
  "a:sneak_calm": { loop: 17.777778, gain: 1.35 },
  "a:sneak_action": { loop: 15.11811, gain: 1.15 },
  "a:clash_calm": { loop: 16 },
  "a:clash_action": { loop: 13.617021 },
  "a:blink_calm": { loop: 20.869565 },
  "a:blink_action": { loop: 17.777778 },
  "a:zib_calm": { loop: 18.461538 },
  "a:zib_action": { loop: 15.737705 },
  "a:bridge_calm": { loop: 17.142857 },
  "a:bridge_action": { loop: 15 },
  "a:pantry_calm": { loop: 19.2, gain: 1.3 },
  "a:pantry_action": { loop: 16.842105, gain: 1.3 },
  "a:beeps_calm": { loop: 16 },
  "a:beeps_action": { loop: 13.913043 },
  "a:cafe_calm": { loop: 20 },
  "a:cafe_action": { loop: 17.454545 },
  "a:glow_calm": { loop: 19.2 },
  "a:glow_action": { loop: 16.842105 },
  "a:shadow_calm": { loop: 20.869565, gain: 1.40 },
  "a:shadow_action": { loop: 18.285714, gain: 1.36 },
  "a:guard_calm": { loop: 16.551724, gain: 0.75 },
  "a:guard_action": { loop: 14.43609, gain: 0.75 },
  "a:quick_calm": { loop: 22.857143, gain: 1.22 },
  "a:quick_action": { loop: 20.0 },
  "a:whack_calm": { loop: 14.545455, gain: 1.50 },
  "a:whack_action": { loop: 12.715232, gain: 1.40 },
  "a:voices_calm": { loop: 18.461538, gain: 1.33 },
  "a:voices_action": { loop: 16.134454 },
  "a:heist_calm": { loop: 20.0, gain: 1.80 },
  "a:heist_action": { loop: 17.454545, gain: 1.76 },
  "a:oddblob_calm": { loop: 19.2 },
  "a:oddblob_action": { loop: 16.842105 },
  "a:parade_calm": { loop: 17.142857, gain: 1.44 },
  "a:parade_action": { loop: 15.0, gain: 1.41 },
  "a:doors_calm": { loop: 16.0, gain: 0.80 },
  "a:doors_action": { loop: 13.913043, gain: 0.75 },
  "a:balance_calm": { loop: 20.0 },
  "a:balance_action": { loop: 17.454545 },
  "a:jars_calm": { loop: 15.483871 },
  "a:jars_action": { loop: 13.521127 },
  "a:count_calm": { loop: 17.454545 },
  "a:count_action": { loop: 15.238095 },
  "a:turbo_calm": { loop: 13.714286, gain: 0.75 },
  "a:turbo_action": { loop: 11.925466, gain: 0.75 },
  "a:bake_calm": { loop: 17.142857 },
  "a:bake_action": { loop: 15.0 },
  "a:slices_calm": { loop: 17.777778 },
  "a:slices_action": { loop: 15.483871 },
  "a:ninja_calm": { loop: 20.0 },
  "a:ninja_action": { loop: 17.454545 },
  "a:ship_calm": { loop: 21.333333 },
  "a:ship_action": { loop: 18.640777 },
  "a:pipes_calm": { loop: 18.461538, gain: 1.80 },
  "a:pipes_action": { loop: 16.134454, gain: 1.30 },
  "a:firefly_calm": { loop: 26.666667, gain: 1.68 },
  "a:firefly_action": { loop: 23.414634, gain: 1.80 },
  "a:maze_calm": { loop: 15.0 },
  "a:maze_action": { loop: 13.061224 },
  // Nitro Rush racing pack (scripts/gen_racing_audio.py): loudness-matched loops, action -14 LUFS / calm -15.5 LUFS
  "a:race_menu_calm": { loop: 25.714286, gain: 1.01 },
  "a:race_menu_action": { loop: 30.47619, gain: 1.02 },
  "a:race_rock_calm": { loop: 16.0, gain: 1.02 },
  "a:race_rock_action": { loop: 25.263158, gain: 1.01 },
  "a:race_synthwave_calm": { loop: 19.2, gain: 1.00 },
  "a:race_synthwave_action": { loop: 30.0, gain: 1.01 },
  "a:race_edm_calm": { loop: 16.0, gain: 1.01 },
  "a:race_edm_action": { loop: 30.0, gain: 1.02 },
  "a:race_dnb_calm": { loop: 22.325581, gain: 1.00 },
  "a:race_dnb_action": { loop: 22.068966, gain: 1.01 },
  "a:race_trap_calm": { loop: 22.153846, gain: 1.01 },
  "a:race_trap_action": { loop: 26.482759, gain: 1.01 },
  "a:race_chiptune_calm": { loop: 16.0, gain: 1.00 },
  "a:race_chiptune_action": { loop: 24.0, gain: 1.00 },
  "a:race_funk_calm": { loop: 18.461538, gain: 1.00 },
  "a:race_funk_action": { loop: 30.967742, gain: 1.00 },
  "a:race_orchestral_calm": { loop: 21.333333, gain: 1.00 },
  "a:race_orchestral_action": { loop: 27.428571, gain: 1.00 },
  // Drift Kings pack: eurobeat (the classic drift sound) and drift phonk (cowbells + sliding 808)
  "a:race_eurobeat_calm": { loop: 14.545455, gain: 1.00 },
  "a:race_eurobeat_action": { loop: 24.615385, gain: 1.00 },
  "a:race_phonk_calm": { loop: 19.2, gain: 1.00 },
  "a:race_phonk_action": { loop: 29.090909, gain: 1.00 },
  // Highway Heat pack: 70s cop-show chase theme and big-beat breakbeat with acid bass and sirens
  "a:race_chase_calm": { loop: 17.777778, gain: 1.00 },
  "a:race_chase_action": { loop: 27.826087, gain: 1.00 },
  "a:race_bigbeat_calm": { loop: 17.777778, gain: 1.00 },
  "a:race_bigbeat_action": { loop: 28.656716, gain: 1.00 },
  // Moto Rush GP pack: racing metal and hardstyle
  "a:race_metal_calm": { loop: 16.0, gain: 1.00 },
  "a:race_metal_action": { loop: 22.857143, gain: 1.00 },
  "a:race_hardstyle_calm": { loop: 16.0, gain: 1.00 },
  "a:race_hardstyle_action": { loop: 25.6, gain: 1.00 },
  // Blob Brigade pack (scripts/gen_brigade_audio.py): marching band, toy-box polka, boss march
  "a:brigade_march_calm": { loop: 17.777778, gain: 1.00 },
  "a:brigade_march_action": { loop: 30.47619, gain: 1.00 },
  "a:brigade_polka_calm": { loop: 15.737705, gain: 1.00 },
  "a:brigade_polka_action": { loop: 25.945946, gain: 1.00 },
  "a:brigade_boss_action": { loop: 29.090909, gain: 1.00 },
  // Blob Brigade worlds 3–10: sleigh bells, toy-box chiptune, steel drums, spooky swing, jungle drums, big brass, space synth, epic castle
  "a:brigade_sleigh_calm": { loop: 17.142857, gain: 1.00 },
  "a:brigade_sleigh_action": { loop: 27.428571, gain: 1.00 },
  "a:brigade_toybox_calm": { loop: 16.0, gain: 1.00 },
  "a:brigade_toybox_action": { loop: 25.6, gain: 1.00 },
  "a:brigade_steel_calm": { loop: 19.2, gain: 1.00 },
  "a:brigade_steel_action": { loop: 32.542373, gain: 1.00 },
  "a:brigade_spooky_calm": { loop: 17.777778, gain: 1.00 },
  "a:brigade_spooky_action": { loop: 30.0, gain: 1.00 },
  "a:brigade_jungle_calm": { loop: 19.2, gain: 1.00 },
  "a:brigade_jungle_action": { loop: 32.542373, gain: 1.00 },
  "a:brigade_brass_calm": { loop: 18.461538, gain: 1.00 },
  "a:brigade_brass_action": { loop: 30.0, gain: 1.00 },
  "a:brigade_synth_calm": { loop: 18.461538, gain: 1.00 },
  "a:brigade_synth_action": { loop: 30.967742, gain: 1.00 },
  "a:brigade_epic_calm": { loop: 20.0, gain: 1.00 },
  "a:brigade_epic_action": { loop: 28.235294, gain: 1.00 },
  // Momo Boing! pack (scripts/gen_boing_audio.py): calm = menus (with the tune), action = the climb (the bounces play the tune)
  "a:boing_garden_calm": { loop: 18.461538, gain: 1.00 },
  "a:boing_garden_action": { loop: 33.103448, gain: 0.95 },
  "a:boing_candy_calm": { loop: 17.777778, gain: 1.00 },
  "a:boing_candy_action": { loop: 32.0, gain: 0.95 },
  "a:boing_snow_calm": { loop: 20.0, gain: 1.00 },
  "a:boing_snow_action": { loop: 35.555556, gain: 0.95 },
  "a:boing_toy_calm": { loop: 17.142857, gain: 1.00 },
  "a:boing_toy_action": { loop: 30.0, gain: 0.95 },
  "a:boing_beach_calm": { loop: 19.2, gain: 1.00 },
  "a:boing_beach_action": { loop: 34.285714, gain: 0.95 },
  "a:boing_spooky_calm": { loop: 20.869565, gain: 1.00 },
  "a:boing_spooky_action": { loop: 38.4, gain: 0.95 },
  "a:boing_jungle_calm": { loop: 19.2, gain: 1.00 },
  "a:boing_jungle_action": { loop: 34.285714, gain: 0.95 },
  "a:boing_lava_calm": { loop: 18.461538, gain: 1.00 },
  "a:boing_lava_action": { loop: 32.0, gain: 0.95 },
  "a:boing_space_calm": { loop: 19.2, gain: 1.00 },
  "a:boing_space_action": { loop: 32.542373, gain: 0.95 },
  "a:boing_castle_calm": { loop: 18.461538, gain: 1.00 },
  "a:boing_castle_action": { loop: 32.0, gain: 0.95 },
  // Momo Dash! pack (scripts/gen_dash_audio.py): calm = menus, action = the run, chase = thief and boss stages
  "a:dash_pier_calm": { loop: 18.461538, gain: 1.00 },
  "a:dash_pier_action": { loop: 30.967742, gain: 0.95 },
  "a:dash_candy_calm": { loop: 17.454545, gain: 1.00 },
  "a:dash_candy_action": { loop: 30.0, gain: 0.95 },
  "a:dash_chase_action": { loop: 27.428571, gain: 0.95 },
  "a:dash_star_action": { loop: 11.428571, gain: 0.95 },
  "a:dash_jungle_action": { loop: 30.967742, gain: 0.95 },
  "a:dash_snow_action": { loop: 30.0, gain: 0.95 },
  "a:dash_toy_action": { loop: 28.235294, gain: 0.95 },
  "a:dash_spooky_action": { loop: 30.0, gain: 0.95 },
  "a:dash_canyon_action": { loop: 30.47619, gain: 0.95 },
  "a:dash_neon_action": { loop: 30.0, gain: 0.95 },
  "a:dash_lava_action": { loop: 27.428571, gain: 0.95 },
  "a:dash_sky_action": { loop: 32.0, gain: 0.95 },
  "a:dash_space_action": { loop: 29.538462, gain: 0.95 },
  "a:dash_castle_action": { loop: 27.826087, gain: 0.95 },
  // Kiko's Jungle Quest pack (scripts/gen_kiko_audio.py)
  "a:kiko_grove_calm": { loop: 18.461538, gain: 1.00 },
  "a:kiko_grove_action": { loop: 30.967742, gain: 0.95 },
  "a:kiko_river_action": { loop: 30.0, gain: 0.95 },
  "a:kiko_chase_action": { loop: 27.428571, gain: 0.95 },
  "a:kiko_rush_action": { loop: 11.428571, gain: 0.95 },
  "a:kiko_bamboo_action": { loop: 32.0, gain: 0.95 },
  "a:kiko_falls_action": { loop: 30.967742, gain: 0.95 },
  "a:kiko_mushroom_action": { loop: 32.542373, gain: 0.95 },
  "a:kiko_marsh_action": { loop: 30.47619, gain: 0.95 },
  "a:kiko_canopy_action": { loop: 30.0, gain: 0.95 },
  "a:kiko_night_action": { loop: 33.103448, gain: 0.95 },
  "a:kiko_blossom_action": { loop: 30.967742, gain: 0.95 },
  "a:kiko_caves_action": { loop: 32.0, gain: 0.95 },
  "a:kiko_autumn_action": { loop: 30.47619, gain: 0.95 },
  "a:kiko_plains_action": { loop: 30.0, gain: 0.95 },
  "a:kiko_mangrove_action": { loop: 32.542373, gain: 0.95 },
  "a:kiko_snow_action": { loop: 30.0, gain: 0.95 },
  "a:kiko_volcano_action": { loop: 28.235294, gain: 0.95 },
  "a:kiko_boss_action": { loop: 26.30137, gain: 0.95 },
  // Puddo's Clayland (scripts/gen_clay_audio.py)
  "a:clay_shore_action": { loop: 30.967742 },
  "a:clay_grove_action": { loop: 30 },
  "a:clay_caves_action": { loop: 32.5424 },
  "a:clay_lagoon_action": { loop: 31.4754 },
  "a:clay_cliffs_action": { loop: 30.4762 },
  "a:clay_candy_action": { loop: 29.0909 },
  "a:clay_toybox_action": { loop: 29.5385 },
  "a:clay_mire_action": { loop: 33.6842 },
  "a:clay_peaks_action": { loop: 30.4762 },
  "a:clay_dunes_action": { loop: 32 },
  "a:clay_lantern_action": { loop: 34.9091 },
  "a:clay_factory_action": { loop: 30.4762 },
  "a:clay_temple_action": { loop: 31.4754 },
  "a:clay_clouds_action": { loop: 32 },
  "a:clay_neon_action": { loop: 30 },
  "a:clay_volcano_action": { loop: 28.2353 },
  "a:clay_crystal_action": { loop: 32.5424 },
  "a:clay_pirate_action": { loop: 30 },
  "a:clay_moon_action": { loop: 30.967742 },
  "a:clay_castle_action": { loop: 29.0909 },
  "a:clay_boss_action": { loop: 25.9459 },
  "a:clay_chase_action": { loop: 25.2632 },
  "a:clay_bonus_action": { loop: 27.4286 },
  "a:clay_star_action": { loop: 23.4146 },
  "a:clay_map_calm": { loop: 19.2 },
  // Glowfold (scripts/gen_glow_audio.py)
  "a:glow_title_calm": { loop: 20.869565 },
  "a:glow_neon_action": { loop: 34.285714 },
  "a:glow_pulse_action": { loop: 32.542373 },
  "a:glow_circuit_action": { loop: 30.967742 },
  "a:glow_grid_action": { loop: 33.103448 },
  "a:glow_laser_action": { loop: 30 },
  "a:glow_orbit_action": { loop: 38.4 },
  "a:glow_prism_action": { loop: 35.555556 },
  "a:glow_arcade_action": { loop: 29.090909 },
  "a:glow_skyline_action": { loop: 32 },
  "a:glow_daily_action": { loop: 33.684211 },
  // Crownfold (scripts/gen_crown_audio.py)
  "a:crown_title_calm": { loop: 20.869565 },
  "a:crown_court_action": { loop: 36.923077 },
  "a:crown_waltz_action": { loop: 40 },
  "a:crown_bishop_action": { loop: 43.636364 },
  "a:crown_gallop_action": { loop: 29.090909 },
  "a:crown_ruins_action": { loop: 41.73913 },
  "a:crown_watch_action": { loop: 34.285714 },
  "a:crown_orbit_action": { loop: 33.103448 },
  "a:crown_voyage_action": { loop: 38.4 },
  "a:crown_anthem_action": { loop: 35.555556 },
  "a:crown_daily_action": { loop: 34.909091 },
  // Treatrio (scripts/gen_treat_audio.py)
  "a:treat_title_calm": { loop: 20.869565 },
  "a:treat_bakery_action": { loop: 35.555556 },
  "a:treat_candy_action": { loop: 32 },
  "a:treat_gelato_action": { loop: 36.923077 },
  "a:treat_orchard_action": { loop: 34.285714 },
  "a:treat_tea_action": { loop: 41.73913 },
  "a:treat_cocoa_action": { loop: 40 },
  "a:treat_diner_action": { loop: 29.090909 },
  "a:treat_carnival_action": { loop: 33.103448 },
  // Rope Loop (scripts/gen_rope_audio.py)
  "a:rope_title_calm": { loop: 20.869565 },
  "a:rope_sail_action": { loop: 38.4 },
  "a:rope_knit_action": { loop: 41.73913 },
  "a:rope_circus_action": { loop: 31.47541 },
  "a:rope_gym_action": { loop: 30.47619 },
  "a:rope_pier_action": { loop: 39.183673 },
  "a:rope_craft_action": { loop: 33.684211 },
  "a:rope_toy_action": { loop: 32.542373 },
  "a:rope_bead_action": { loop: 36.923077 },
  "a:rope_ribbon_action": { loop: 42.666667 },
  "a:rope_lantern_action": { loop: 43.636364 },
  "a:rope_snow_action": { loop: 40.0 },
  "a:rope_neon_action": { loop: 34.909091 },
  // Blade Harvest (scripts/gen_harvest_audio.py)
  "a:harvest_title_calm": { loop: 20.869565 },
  "a:harvest_sunrise_action": { loop: 30.47619 },
  "a:harvest_patch_action": { loop: 29.090909 },
  "a:harvest_melon_action": { loop: 27.826087 },
  "a:harvest_berry_action": { loop: 31.47541 },
  "a:harvest_tropic_action": { loop: 26.666667 },
  "a:harvest_market_action": { loop: 30.0 },
  "a:harvest_citrus_action": { loop: 25.6 },
  "a:harvest_pumpkin_action": { loop: 32.542373 },
  "a:harvest_garden_action": { loop: 28.235294 },
  "a:harvest_moon_action": { loop: 27.428571 },
  "a:harvest_festival_action": { loop: 29.090909 },
  "a:harvest_jungle_action": { loop: 27.826087 },
  "a:harvest_frost_action": { loop: 26.666667 },
  "a:harvest_desert_action": { loop: 30.0 },
  "a:harvest_cherry_action": { loop: 25.6 },
  "a:harvest_storm_action": { loop: 28.656716 },
  "a:harvest_rainbow_action": { loop: 24.615385 },
  "a:harvest_volcano_action": { loop: 30.967742 },
  "a:harvest_isle_action": { loop: 27.042254 },
  "a:harvest_grand_action": { loop: 26.30137 },
  // Wobble Wheels (scripts/gen_wobble_audio.py)
  "a:wobble_title_calm": { loop: 18.461538 },
  "a:wobble_meadow_action": { loop: 29.090909 },
  "a:wobble_desert_action": { loop: 30.47619 },
  "a:wobble_snow_action": { loop: 30.967742 },
  "a:wobble_candy_action": { loop: 27.428571 },
  "a:wobble_forest_action": { loop: 30.0 },
  "a:wobble_city_action": { loop: 25.6 },
  "a:wobble_beach_action": { loop: 32.0 },
  "a:wobble_moon_action": { loop: 32.542373 },
  "a:wobble_lava_action": { loop: 24.615385 },
  "a:wobble_sky_action": { loop: 29.538462 },
  "a:wobble_autumn_action": { loop: 30.0 },
  "a:wobble_ice_action": { loop: 31.47541 },
  "a:wobble_jungle_action": { loop: 28.656716 },
  "a:wobble_toy_action": { loop: 26.666667 },
  "a:wobble_night_action": { loop: 32.0 },
  "a:wobble_canyon_action": { loop: 27.826087 },
  "a:wobble_crystal_action": { loop: 30.47619 },
  "a:wobble_farm_action": { loop: 28.235294 },
  "a:wobble_volcano_action": { loop: 24.0 },
  "a:wobble_rainbow_action": { loop: 27.042254 },
  // Bubble Siege (scripts/gen_siege_audio.py)
  "a:siege_title_calm": { loop: 19.2 },
  "a:siege_sunny_action": { loop: 30.967742 },
  "a:siege_ocean_action": { loop: 32.542373 },
  "a:siege_candy_action": { loop: 29.090909 },
  "a:siege_jungle_action": { loop: 30.47619 },
  "a:siege_night_action": { loop: 34.285714 },
  "a:siege_desert_action": { loop: 31.47541 },
  "a:siege_frost_action": { loop: 33.103448 },
  "a:siege_lava_action": { loop: 27.428571 },
  "a:siege_garden_action": { loop: 32.0 },
  "a:siege_galaxy_action": { loop: 32.542373 },
  "a:siege_berry_action": { loop: 29.538462 },
  "a:siege_reef_action": { loop: 33.684211 },
  "a:siege_toy_action": { loop: 28.235294 },
  "a:siege_cloud_action": { loop: 32.542373 },
  "a:siege_neon_action": { loop: 26.30137 },
  "a:siege_autumn_action": { loop: 32.0 },
  "a:siege_sakura_action": { loop: 33.103448 },
  "a:siege_storm_action": { loop: 28.656716 },
  "a:siege_rainbow_action": { loop: 27.826087 },
  "a:siege_crown_action": { loop: 30.0 },
  // Twinkle Tap (scripts/gen_twinkle_audio.py)
  "a:twinkle_title_calm": { loop: 20.869565 },
  "a:twinkle_candy_action": { loop: 32.542373 },
  "a:twinkle_aqua_action": { loop: 34.909091 },
  "a:twinkle_ember_action": { loop: 30.47619 },
  "a:twinkle_mint_action": { loop: 33.684211 },
  "a:twinkle_violet_action": { loop: 35.555556 },
  "a:twinkle_sunset_action": { loop: 32.0 },
  "a:twinkle_frost_action": { loop: 36.923077 },
  "a:twinkle_jungle_action": { loop: 31.47541 },
  "a:twinkle_rose_action": { loop: 34.285714 },
  "a:twinkle_gold_action": { loop: 30.0 },
  "a:twinkle_deep_action": { loop: 38.4 },
  "a:twinkle_lemon_action": { loop: 30.967742 },
  "a:twinkle_coral_action": { loop: 33.103448 },
  "a:twinkle_storm_action": { loop: 29.538462 },
  "a:twinkle_berry_action": { loop: 32.542373 },
  "a:twinkle_lava_action": { loop: 28.656716 },
  "a:twinkle_pearl_action": { loop: 36.226415 },
  "a:twinkle_neon_action": { loop: 27.826087 },
  "a:twinkle_dream_action": { loop: 37.647059 },
  "a:twinkle_crown_action": { loop: 30.47619 },
  // Chop Hop (scripts/gen_chop_audio.py)
  "a:chop_title_calm": { loop: 19.591837 },
  "a:chop_meadow_action": { loop: 30.967742 },
  "a:chop_candy_action": { loop: 29.090909 },
  "a:chop_veggie_action": { loop: 32.542373 },
  "a:chop_beach_action": { loop: 34.285714 },
  "a:chop_snow_action": { loop: 32.0 },
  "a:chop_burger_action": { loop: 30.0 },
  "a:chop_autumn_action": { loop: 33.103448 },
  "a:chop_sushi_action": { loop: 31.47541 },
  "a:chop_desert_action": { loop: 30.47619 },
  "a:chop_night_action": { loop: 34.909091 },
  "a:chop_berry_action": { loop: 28.656716 },
  "a:chop_mushroom_action": { loop: 32.0 },
  "a:chop_bakery_action": { loop: 30.47619 },
  "a:chop_tropic_action": { loop: 32.542373 },
  "a:chop_crystal_action": { loop: 30.0 },
  "a:chop_sakura_action": { loop: 33.684211 },
  "a:chop_volcano_action": { loop: 27.428571 },
  "a:chop_rainbow_action": { loop: 27.826087 },
  "a:chop_cloud_action": { loop: 33.103448 },
  "a:chop_vault_action": { loop: 25.6 },
  // Flutter Pairs (scripts/gen_flutter_audio.py)
  "a:flutter_title_calm": { loop: 20.869565 },
  "a:flutter_meadow_action": { loop: 38.4 },
  "a:flutter_orchard_action": { loop: 41.73913 },
  "a:flutter_pond_action": { loop: 31.47541 },
  "a:flutter_garden_action": { loop: 30.47619 },
  "a:flutter_forest_action": { loop: 39.183673 },
  "a:flutter_dunes_action": { loop: 33.684211 },
  "a:flutter_cliffs_action": { loop: 32.542373 },
  "a:flutter_berry_action": { loop: 36.923077 },
  "a:flutter_snow_action": { loop: 42.666667 },
  "a:flutter_autumn_action": { loop: 43.636364 },
  "a:flutter_lagoon_action": { loop: 40.0 },
  "a:flutter_night_action": { loop: 34.909091 },
  "a:flutter_sunset_action": { loop: 35.555556 },
  "a:flutter_mint_action": { loop: 38.4 },
  "a:flutter_lavender_action": { loop: 29.538462 },
  "a:flutter_honey_action": { loop: 28.656716 },
  "a:flutter_coral_action": { loop: 36.226415 },
  "a:flutter_storm_action": { loop: 31.47541 },
  "a:flutter_rainbow_action": { loop: 30.47619 },
  "a:flutter_starry_action": { loop: 34.285714 },
  // Skyrift Gems (scripts/gen_skyrift_audio.py)
  "a:skyrift_title_calm": { loop: 20.869565 },
  "a:skyrift_meadow_action": { loop: 38.4 },
  "a:skyrift_sunrise_action": { loop: 41.73913 },
  "a:skyrift_spire_action": { loop: 31.47541 },
  "a:skyrift_harbor_action": { loop: 30.47619 },
  "a:skyrift_falls_action": { loop: 39.183673 },
  "a:skyrift_keep_action": { loop: 33.684211 },
  "a:skyrift_ember_action": { loop: 32.542373 },
  "a:skyrift_frost_action": { loop: 36.923077 },
  "a:skyrift_jade_action": { loop: 42.666667 },
  "a:skyrift_coral_action": { loop: 43.636364 },
  "a:skyrift_storm_action": { loop: 40.0 },
  "a:skyrift_lotus_action": { loop: 34.909091 },
  "a:skyrift_amber_action": { loop: 35.555556 },
  "a:skyrift_aurora_action": { loop: 38.4 },
  "a:skyrift_thunder_action": { loop: 29.538462 },
  "a:skyrift_petal_action": { loop: 28.656716 },
  "a:skyrift_starfall_action": { loop: 36.226415 },
  "a:skyrift_mist_action": { loop: 31.47541 },
  "a:skyrift_bastion_action": { loop: 30.47619 },
  "a:skyrift_crown_action": { loop: 34.285714 },
  // Wiggle Way (scripts/gen_wiggle_audio.py)
  "a:wiggle_title_calm": { loop: 20.869565 },
  "a:wiggle_meadow_action": { loop: 38.4 },
  "a:wiggle_orchard_action": { loop: 41.73913 },
  "a:wiggle_canyon_action": { loop: 31.47541 },
  "a:wiggle_cave_action": { loop: 30.47619 },
  "a:wiggle_plum_action": { loop: 39.183673 },
  "a:wiggle_cliffs_action": { loop: 33.684211 },
  "a:wiggle_glen_action": { loop: 32.542373 },
  "a:wiggle_autumn_action": { loop: 36.923077 },
  "a:wiggle_frost_action": { loop: 42.666667 },
  "a:wiggle_dunes_action": { loop: 43.636364 },
  "a:wiggle_night_action": { loop: 40.0 },
  "a:wiggle_candy_action": { loop: 34.909091 },
  // Bead Rush (scripts/gen_bead_audio.py)
  "a:bead_title_calm": { loop: 20.869565 },
  "a:bead_neon_action": { loop: 32.542373 },
  "a:bead_candy_action": { loop: 35.555556 },
  "a:bead_laser_action": { loop: 30.0 },
  "a:bead_red_action": { loop: 30.967742 },
  "a:bead_turbo_action": { loop: 33.103448 },
  "a:bead_twin_action": { loop: 31.47541 },
  "a:bead_crystal_action": { loop: 29.090909 },
  "a:bead_sunset_action": { loop: 32.0 },
  "a:bead_frost_action": { loop: 30.47619 },
  "a:bead_lava_action": { loop: 38.4 },
  "a:bead_galaxy_action": { loop: 34.285714 },
  "a:bead_core_action": { loop: 28.235294 },
  // Neon Tac Duel (scripts/gen_tac_audio.py)
  "a:tac_title_calm": { loop: 20.869565 },
  "a:tac_city_action": { loop: 32.542373 },
  "a:tac_lagoon_action": { loop: 35.555556 },
  "a:tac_arcade_action": { loop: 30.0 },
  "a:tac_drop_action": { loop: 30.967742 },
  "a:tac_loop_action": { loop: 33.103448 },
  "a:tac_plaza_action": { loop: 31.47541 },
  "a:tac_highway_action": { loop: 29.090909 },
  "a:tac_rink_action": { loop: 32.0 },
  "a:tac_vault_action": { loop: 30.47619 },
  "a:tac_garden_action": { loop: 38.4 },
  "a:tac_port_action": { loop: 34.285714 },
  "a:tac_core_action": { loop: 28.235294 },
  // Band Bend (scripts/gen_band_audio.py)
  "a:band_title_calm": { loop: 20.869565 },
  "a:band_sky_action": { loop: 38.4 },
  "a:band_mint_action": { loop: 41.73913 },
  "a:band_peach_action": { loop: 31.47541 },
  "a:band_ocean_action": { loop: 30.47619 },
  "a:band_lilac_action": { loop: 39.183673 },
  "a:band_sunny_action": { loop: 33.684211 },
  "a:band_coral_action": { loop: 32.542373 },
  "a:band_jade_action": { loop: 36.923077 },
  "a:band_night_action": { loop: 42.666667 },
  "a:band_candy_action": { loop: 43.636364 },
  "a:band_frost_action": { loop: 40.0 },
  "a:band_ember_action": { loop: 34.909091 },
  // Slide Splash (scripts/gen_splash_audio.py)
  "a:splash_title_calm": { loop: 20.869565 },
  "a:splash_mint_action": { loop: 33.103448 },
  "a:splash_gum_action": { loop: 31.47541 },
  "a:splash_ocean_action": { loop: 38.4 },
  "a:splash_sunset_action": { loop: 34.909091 },
  "a:splash_lavender_action": { loop: 42.666667 },
  "a:splash_lemon_action": { loop: 30.47619 },
  "a:splash_coral_action": { loop: 36.923077 },
  "a:splash_forest_action": { loop: 38.4 },
  "a:splash_galaxy_action": { loop: 35.555556 },
  "a:splash_candy_action": { loop: 32.542373 },
  "a:splash_ice_action": { loop: 40.0 },
  "a:splash_lava_action": { loop: 30.967742 },
  // Plank Panic (scripts/gen_plank_audio.py)
  "a:plank_title_calm": { loop: 20.869565 },
  "a:plank_pine_action": { loop: 35.555556 },
  "a:plank_oak_action": { loop: 39.183673 },
  "a:plank_toy_action": { loop: 32.542373 },
  "a:plank_ship_action": { loop: 38.4 },
  "a:plank_clock_action": { loop: 34.285714 },
  "a:plank_tree_action": { loop: 34.909091 },
  "a:plank_barn_action": { loop: 30.967742 },
  "a:plank_garage_action": { loop: 32.0 },
  "a:plank_cabin_action": { loop: 42.666667 },
  "a:plank_bamboo_action": { loop: 36.923077 },
  "a:plank_castle_action": { loop: 33.684211 },
  "a:plank_star_action": { loop: 36.226415 },
  // Noodle Pups (scripts/gen_pups_audio.py)
  "a:pups_title_calm": { loop: 20.869565 },
  "a:pups_yard_action": { loop: 32.542373 },
  "a:pups_beach_action": { loop: 38.4 },
  "a:pups_snow_action": { loop: 40.0 },
  "a:pups_city_action": { loop: 32.0 },
  "a:pups_farm_action": { loop: 30.967742 },
  "a:pups_autumn_action": { loop: 38.4 },
  "a:pups_garden_action": { loop: 41.73913 },
  "a:pups_lake_action": { loop: 42.666667 },
  "a:pups_desert_action": { loop: 36.923077 },
  "a:pups_rain_action": { loop: 40.851064 },
  "a:pups_candy_action": { loop: 33.103448 },
  "a:pups_night_action": { loop: 45.714286 },
  // Arrow Unveil (scripts/gen_unveil_audio.py)
  "a:unveil_title_calm": { loop: 20.869565 },
  "a:unveil_sunset_action": { loop: 40.0 },
  "a:unveil_lake_action": { loop: 42.666667 },
  "a:unveil_meadow_action": { loop: 32.542373 },
  "a:unveil_city_action": { loop: 31.47541 },
  "a:unveil_desert_action": { loop: 36.923077 },
  "a:unveil_aurora_action": { loop: 45.714286 },
  "a:unveil_blossom_action": { loop: 41.73913 },
  "a:unveil_reef_action": { loop: 36.226415 },
  "a:unveil_autumn_action": { loop: 38.4 },
  "a:unveil_space_action": { loop: 34.909091 },
  "a:unveil_village_action": { loop: 40.0 },
  "a:unveil_balloon_action": { loop: 33.103448 },
  // Melon Merge Fiesta (scripts/gen_melon_audio.py)
  "a:melon_title_calm": { loop: 20.869565 },
  "a:melon_farm_action": { loop: 33.103448 },
  "a:melon_beach_action": { loop: 36.923077 },
  "a:melon_berry_action": { loop: 32.0 },
  "a:melon_citrus_action": { loop: 30.47619 },
  "a:melon_smoothie_action": { loop: 41.73913 },
  "a:melon_night_action": { loop: 43.636364 },
  "a:melon_green_action": { loop: 39.183673 },
  "a:melon_vine_action": { loop: 34.285714 },
  // Neon Ace Hold'em (scripts/gen_holdem_audio.py)
  "a:holdem_lobby_calm": { loop: 91.428571 },
  "a:holdem_exotica_action": { loop: 110.769231 },
  "a:holdem_chacha_action": { loop: 99.310345 },
  "a:holdem_mambo_action": { loop: 65.454545 },
  "a:holdem_synth_action": { loop: 110.769231 },
  "a:holdem_bigband_action": { loop: 75.789474 },
  "a:holdem_spy_action": { loop: 92.903226 },
  "a:holdem_disco_action": { loop: 97.627119 },
  "a:holdem_tension_action": { loop: 93.913043 },
  // Spades Night (scripts/gen_spades_audio.py)
  "a:spades_lobby_calm": { loop: 103.783784 },
  "a:spades_soul_action": { loop: 120.0 },
  "a:spades_porch_action": { loop: 98.181818 },
  "a:spades_groove_action": { loop: 80.0 },
  "a:spades_motown_action": { loop: 94.42623 },
  "a:spades_highlife_action": { loop: 74.482759 },
  "a:spades_organ_action": { loop: 120.0 },
  "a:spades_acid_action": { loop: 115.2 },
  // Silkweb Spider Solitaire (scripts/gen_spider_audio.py)
  "a:spider_lobby_calm": { loop: 96.0 },
  "a:spider_nocturne_action": { loop: 127.058824 },
  "a:spider_harp_action": { loop: 65.454545 },
  "a:spider_strings_action": { loop: 110.769231 },
  "a:spider_guitar_action": { loop: 120.0 },
  "a:spider_celesta_action": { loop: 96.0 },
  "a:spider_cello_action": { loop: 120.0 },
  "a:spider_drift_action": { loop: 109.714286 },
  // Gin Rummy Lounge (scripts/gen_gin_audio.py)
  "a:gin_lobby_calm": { loop: 87.272727 },
  "a:gin_smoky_action": { loop: 87.272727 },
  "a:gin_bossa_action": { loop: 84.705882 },
  "a:gin_ballad_action": { loop: 87.272727 },
  "a:gin_waltz_action": { loop: 73.846154 },
  "a:gin_shuffle_action": { loop: 77.142857 },
  "a:gin_velvet_action": { loop: 97.627119 },
  "a:gin_rain_action": { loop: 91.428571 },
  // Marble Merge 2048 (scripts/gen_marble_audio.py)
  "a:marble_title_calm": { loop: 20.869565 },
  "a:marble_toy_action": { loop: 34.285714 },
  "a:marble_candy_action": { loop: 32.0 },
  "a:marble_sea_action": { loop: 39.183673 },
  "a:marble_arcade_action": { loop: 29.538462 },
  "a:marble_cave_action": { loop: 43.636364 },
  "a:marble_forge_action": { loop: 31.47541 },
  "a:marble_globe_action": { loop: 38.4 },
  "a:marble_garden_action": { loop: 40.851064 },
  // Merge Nova (scripts/gen_nova_audio.py)
  "a:nova_title_calm": { loop: 20.869565 },
  "a:nova_nebula_action": { loop: 32.0 },
  "a:nova_comet_action": { loop: 30.0 },
  "a:nova_rings_action": { loop: 38.4 },
  "a:nova_aurora_action": { loop: 42.666667 },
  "a:nova_flare_action": { loop: 30.967742 },
  "a:nova_ice_action": { loop: 40.0 },
  "a:nova_hole_action": { loop: 45.714286 },
  "a:nova_stars_action": { loop: 31.47541 },
  // Jade Slide (scripts/gen_jade_audio.py)
  "a:jade_title_calm": { loop: 20.869565 },
  "a:jade_jade_action": { loop: 41.73913 },
  "a:jade_lantern_action": { loop: 32.542373 },
  "a:jade_porcelain_action": { loop: 43.636364 },
  "a:jade_bamboo_action": { loop: 38.4 },
  "a:jade_gold_action": { loop: 40.0 },
  "a:jade_plum_action": { loop: 40.851064 },
  "a:jade_moon_action": { loop: 45.714286 },
  "a:jade_ink_action": { loop: 49.230769 },
  // Picnic Pairs (scripts/gen_picnic_audio.py)
  "a:picnic_title_calm": { loop: 20.869565 },
  "a:picnic_meadow_action": { loop: 34.285714 },
  "a:picnic_beach_action": { loop: 35.555556 },
  "a:picnic_forest_action": { loop: 36.226415 },
  "a:picnic_lake_action": { loop: 40.851064 },
  "a:picnic_orchard_action": { loop: 32.0 },
  "a:picnic_garden_action": { loop: 38.4 },
  "a:picnic_camp_action": { loop: 39.183673 },
  "a:picnic_lantern_action": { loop: 44.651163 },
  // Bubble Breeze (scripts/gen_breeze_audio.py)
  "a:breeze_title_calm": { loop: 20.869565 },
  "a:breeze_sky_action": { loop: 33.103448 },
  "a:breeze_candy_action": { loop: 30.967742 },
  "a:breeze_lagoon_action": { loop: 36.923077 },
  "a:breeze_autumn_action": { loop: 34.909091 },
  "a:breeze_snow_action": { loop: 41.73913 },
  "a:breeze_dusk_action": { loop: 35.555556 },
  "a:breeze_aurora_action": { loop: 42.666667 },
  "a:breeze_night_action": { loop: 44.651163 },
  // Bubble Relics (scripts/gen_relic_audio.py)
  "a:relic_title_calm": { loop: 20.869565 },
  "a:relic_jungle_action": { loop: 36.923077 },
  "a:relic_torch_action": { loop: 34.285714 },
  "a:relic_serpent_action": { loop: 40.0 },
  "a:relic_crystal_action": { loop: 41.73913 },
  "a:relic_sunken_action": { loop: 45.714286 },
  "a:relic_gold_action": { loop: 32.0 },
  "a:relic_moon_action": { loop: 43.636364 },
  "a:relic_dragon_action": { loop: 30.0 },
  // Sproutpop (scripts/gen_sprout_audio.py)
  "a:sprout_title_calm": { loop: 20.869565 },
  "a:sprout_meadow_action": { loop: 34.285714 },
  "a:sprout_sunflower_action": { loop: 30.967742 },
  "a:sprout_lotus_action": { loop: 43.636364 },
  "a:sprout_mushroom_action": { loop: 38.4 },
  "a:sprout_cherry_action": { loop: 40 },
  "a:sprout_cactus_action": { loop: 35.555556 },
  "a:sprout_lavender_action": { loop: 41.73913 },
  "a:sprout_moonflower_action": { loop: 45.714286 },
  // Moonvial (scripts/gen_vial_audio.py)
  "a:vial_title_calm": { loop: 20.869565 },
  "a:vial_lantern_action": { loop: 41.73913 },
  "a:vial_firefly_action": { loop: 38.4 },
  "a:vial_crystal_action": { loop: 43.636364 },
  "a:vial_starfall_action": { loop: 45.714286 },
  "a:vial_aurora_action": { loop: 48 },
  "a:vial_orchard_action": { loop: 39.183673 },
  "a:vial_harbor_action": { loop: 40 },
  "a:vial_nebula_action": { loop: 42.666667 },
  // Blocktide (scripts/gen_tide_audio.py)
  "a:tide_title_calm": { loop: 20.869565 },
  "a:tide_lagoon_action": { loop: 36.923077 },
  "a:tide_reef_action": { loop: 33.103448 },
  "a:tide_kelp_action": { loop: 40 },
  "a:tide_wreck_action": { loop: 38.4 },
  "a:tide_caves_action": { loop: 41.73913 },
  "a:tide_ice_action": { loop: 39.183673 },
  "a:tide_vent_action": { loop: 30.967742 },
  "a:tide_moon_action": { loop: 43.636364 },
  // Quiltfold (scripts/gen_quilt_audio.py)
  "a:quilt_title_calm": { loop: 20.869565 },
  "a:quilt_cozy_action": { loop: 40 },
  "a:quilt_craft_action": { loop: 35.555556 },
  "a:quilt_checker_action": { loop: 33.103448 },
  "a:quilt_ribbon_action": { loop: 38.4 },
  "a:quilt_window_action": { loop: 40.851064 },
  "a:quilt_mystery_action": { loop: 36.923077 },
  "a:quilt_dance_action": { loop: 31.47541 },
  "a:quilt_farm_action": { loop: 34.909091 },
  "a:quilt_grand_action": { loop: 39.183673 },
  "a:quilt_daily_action": { loop: 34.285714 },
  // Trailfold (scripts/gen_trail_audio.py)
  "a:trail_title_calm": { loop: 20.869565 },
  "a:trail_glide_action": { loop: 32.542373 },
  "a:trail_maze_action": { loop: 35.555556 },
  "a:trail_island_action": { loop: 34.285714 },
  "a:trail_prism_action": { loop: 36.923077 },
  "a:trail_arrow_action": { loop: 30.47619 },
  "a:trail_bends_action": { loop: 34.909091 },
  "a:trail_orbit_action": { loop: 38.4 },
  "a:trail_twin_action": { loop: 33.684211 },
  "a:trail_summit_action": { loop: 39.183673 },
  "a:trail_daily_action": { loop: 33.103448 },
  // Sudoku Ninefold (scripts/gen_sudoku_audio.py)
  "a:sudoku_title_calm": { loop: 20.869565 },
  "a:sudoku_pebble_action": { loop: 33.684211 },
  "a:sudoku_garden_action": { loop: 36.226415 },
  "a:sudoku_studio_action": { loop: 41.73913 },
  "a:sudoku_cosmos_action": { loop: 38.4 },
  "a:sudoku_summit_action": { loop: 40 },
  "a:sudoku_noir_action": { loop: 36.923077 },
  "a:sudoku_neon_action": { loop: 30.967742 },
  "a:sudoku_ember_action": { loop: 33.103448 },
  "a:sudoku_dojo_action": { loop: 39.183673 },
  "a:sudoku_daily_action": { loop: 34.909091 },
  "a:sudoku_blitz_action": { loop: 27.428571 },
  "a:sudoku_epic_action": { loop: 31.47541 },
  // Slurp Lab (scripts/gen_slurp_audio.py)
  "a:slurp_title_calm": { loop: 20 },
  "a:slurp_bubble_action": { loop: 34.285714 },
  "a:slurp_candy_action": { loop: 32 },
  "a:slurp_garden_action": { loop: 36.226415 },
  "a:slurp_crystal_action": { loop: 38.4 },
  "a:slurp_ocean_action": { loop: 34.909091 },
  "a:slurp_exam_action": { loop: 30 },
  "a:slurp_ice_action": { loop: 36.923077 },
  "a:slurp_honey_action": { loop: 40 },
  "a:slurp_vault_action": { loop: 35.555556 },
  "a:slurp_soap_action": { loop: 33.103448 },
  "a:slurp_rainbow_action": { loop: 30.967742 },
  "a:slurp_jelly_action": { loop: 32.542373 },
  "a:slurp_paint_action": { loop: 34.909091 },
  "a:slurp_wind_action": { loop: 30.47619 },
  "a:slurp_space_action": { loop: 38.4 },
  "a:slurp_spin_action": { loop: 31.47541 },
  "a:slurp_clock_action": { loop: 34.285714 },
  "a:slurp_toy_action": { loop: 32 },
  "a:slurp_bridge_action": { loop: 36.226415 },
  "a:slurp_factory_action": { loop: 30 },
  "a:slurp_fireworks_action": { loop: 29.538462 },
  "a:slurp_mirror_action": { loop: 37.647059 },
  "a:slurp_glass_action": { loop: 35.555556 },
  "a:slurp_kitchen_action": { loop: 33.103448 },
  "a:slurp_snow_action": { loop: 40 },
  "a:slurp_robot_action": { loop: 30.967742 },
  "a:slurp_fuse_action": { loop: 28.656716 },
  "a:slurp_maze_action": { loop: 34.909091 },
  "a:slurp_dream_action": { loop: 43.636364 },
  "a:slurp_sky_action": { loop: 33.684211 },
  "a:slurp_grand_action": { loop: 30.47619 },
  // Tondu's Vine Climb (scripts/gen_vine_audio.py)
  "a:vine_title_calm": { loop: 20 },
  "a:vine_garden_action": { loop: 33.103448 },
  "a:vine_orchard_action": { loop: 32.542373 },
  "a:vine_bamboo_action": { loop: 34.285714 },
  "a:vine_banana_action": { loop: 31.47541 },
  "a:vine_tea_action": { loop: 35.555556 },
  "a:vine_lotus_action": { loop: 34.909091 },
  "a:vine_coast_action": { loop: 30.967742 },
  "a:vine_rose_action": { loop: 32 },
  "a:vine_fern_action": { loop: 33.684211 },
  "a:vine_canopy_action": { loop: 30.47619 },
  "a:vine_mushroom_action": { loop: 32.542373 },
  "a:vine_monsoon_action": { loop: 32 },
  "a:vine_sunflower_action": { loop: 30 },
  "a:vine_ruins_action": { loop: 33.103448 },
  "a:vine_firefly_action": { loop: 36.923077 },
  "a:vine_waterfall_action": { loop: 31.47541 },
  "a:vine_banyan_action": { loop: 30 },
  "a:vine_gourd_action": { loop: 30.967742 },
  "a:vine_orchid_action": { loop: 34.285714 },
  "a:vine_mangrove_action": { loop: 30.47619 },
  "a:vine_pine_action": { loop: 32.542373 },
  "a:vine_spice_action": { loop: 29.538462 },
  "a:vine_blossom_action": { loop: 32 },
  "a:vine_temple_action": { loop: 30.967742 },
  "a:vine_glow_action": { loop: 30 },
  "a:vine_thicket_action": { loop: 28.656716 },
  "a:vine_storm_action": { loop: 28.235294 },
  "a:vine_cloud_action": { loop: 30.47619 },
  "a:vine_sky_action": { loop: 29.090909 },
  "a:vine_crown_action": { loop: 27.826087 },
  "a:vine_guardian_action": { loop: 27.428571 },
};

const sfxFile = (k: string) => (k.startsWith("a:") ? `arcade/sfx_${k.slice(2)}.mp3` : k.startsWith("v:") ? `arcade/voice_${k.slice(2)}.mp3` : `sfx_${k}.mp3`);
const musicFile = (k: string) => (k.startsWith("a:") ? `arcade/music_${k.slice(2)}.mp3` : `music_${k}.mp3`);

export interface SayOptions { pitch?: number; rate?: number }

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private duckGain!: GainNode;
  /** phones: no reverb, a smaller voice budget */
  private lite = false;
  private voices = 0;
  private lastPlay = new Map<string, number>();
  private sfxBus!: GainNode;
  private reverbIn!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  /** files that failed to load, and when (retried after a while instead of on every play) */
  private failed = new Map<string, number>();
  /** decoded music, least recently used first: only a few tracks stay decoded (each is ~10 MB of samples) */
  private musicLru: string[] = [];
  /** the next level's track (kept decoded alongside the one playing) */
  private nextKey = "";
  private vol = { master: 0.9, music: 0.6, sfx: 0.9, muted: false, voice: true, charVoices: true };
  private music: { name: string; gain: GainNode; next: number; sources: AudioBufferSourceNode[]; timer: number } | null = null;
  private unlockBound = false;

  /** Create the context lazily (must happen after a user gesture on iOS / Chrome). */
  ensure() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      // phones (Android above all) need a bigger audio buffer, or every busy frame becomes a crackle
      this.lite = isPhone() && deviceTier() !== "high";
      this.ctx = new AC({ latencyHint: isAndroid() ? 0.06 : "interactive" });
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.master = c.createGain();
      this.musicBus = c.createGain();
      this.duckGain = c.createGain();
      this.sfxBus = c.createGain();
      this.musicBus.connect(this.duckGain).connect(this.master);
      this.sfxBus.connect(this.master);
      // small stereo room: decorrelated L/R noise tails give width on headphones (computers only: a convolution
      // reverb is heavy work for a phone's audio thread)
      const conv = c.createConvolver();
      const len = Math.floor(c.sampleRate * (this.lite ? 0.05 : 1.3));
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 200 ? i / 200 : 1);
      }
      conv.buffer = ir;
      this.reverbIn = c.createGain();
      this.reverbIn.gain.value = 1;
      const wet = c.createGain(); wet.gain.value = 0.35;
      if (!this.lite) this.reverbIn.connect(conv).connect(wet).connect(this.master);
      this.master.connect(comp).connect(c.destination);
      this.applyVolumes(true);
    }
    this.bindUnlock();
    if (this.ctx.state === "suspended" && !this.pausedByGame && !document.hidden) void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private bindUnlock() {
    if (this.unlockBound || typeof window === "undefined") return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.ctx && this.ctx.state !== "running" && !this.pausedByGame && !document.hidden) void this.ctx.resume().catch(() => {});
    };
    for (const ev of ["pointerdown", "touchend", "keydown"]) window.addEventListener(ev, unlock, { passive: true });
    // app/tab goes to the background → silence everything; come back → resume (unless the game is paused)
    const hide = () => {
      window.speechSynthesis?.cancel();
      if (this.ctx?.state === "running") void this.ctx.suspend().catch(() => {});
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) hide(); else unlock(); });
    window.addEventListener("pagehide", hide);
    window.addEventListener("blur", () => { if (document.hidden) hide(); });
  }

  private pausedByGame = false;
  async suspend() {
    this.pausedByGame = true;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    if (this.ctx?.state === "running") await this.ctx.suspend().catch(() => {});
  }
  async resume() { this.pausedByGame = false; if (this.ctx && this.ctx.state !== "running") await this.ctx.resume().catch(() => {}); }

  setVolumes(v: Partial<{ master: number; music: number; sfx: number; muted: boolean; voice: boolean; charVoices: boolean }>) {
    Object.assign(this.vol, v);
    this.applyVolumes();
    if ((v.muted || v.voice === false) && typeof window !== "undefined") window.speechSynthesis?.cancel();
  }

  private applyVolumes(instant = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, tc = instant ? 0.001 : 0.06;
    this.master.gain.setTargetAtTime(this.vol.muted ? 0 : this.vol.master, now, tc);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.62, now, tc);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx * 0.9, now, tc);
  }

  private load(key: string, file: string, pri: Priority = NOW) {
    if (this.buffers.has(key)) { this.touch(key); return Promise.resolve(this.buffers.get(key)!); }
    if (this.loading.has(key)) return this.loading.get(key)!;
    if (performance.now() - (this.failed.get(key) ?? -1e9) < 8000) return Promise.resolve(null);
    const ctx = this.ensure();
    if (!ctx) return Promise.resolve(null);
    const path = BASE + file;
    const p = preloader.want(path, pri)
      .then((ab) => { preloader.take(path); return ab ? ctx.decodeAudioData(ab) : Promise.reject(new Error(file)); })
      .then((b) => { this.buffers.set(key, b); this.loading.delete(key); this.failed.delete(key); this.touch(key); return b; })
      .catch(() => { this.loading.delete(key); this.failed.set(key, performance.now()); return null; });
    this.loading.set(key, p);
    return p;
  }

  /** keep only a few decoded music tracks: the playing one, the next level's, and the most recently used */
  private touch(key: string) {
    if (!key.startsWith("music:")) return;
    const i = this.musicLru.indexOf(key);
    if (i >= 0) this.musicLru.splice(i, 1);
    this.musicLru.push(key);
    const max = lowMemory() || isPhone() ? 2 : 6;
    for (let j = 0; this.musicLru.length > max && j < this.musicLru.length;) {
      const k = this.musicLru[j];
      if (k === key || k === "music:" + this.want || k === "music:" + this.music?.name || k === this.nextKey) { j++; continue; }
      this.musicLru.splice(j, 1);
      this.buffers.delete(k);
    }
  }

  /** get the next level's music ready while this one plays: downloaded and decoded before it's needed */
  prepareMusic(name: MusicName | null) {
    if (!name || typeof window === "undefined") return;
    const key = "music:" + name;
    if (this.nextKey === key) return;
    this.nextKey = key;
    void this.load(key, musicFile(name), NEXT);
  }

  /** tracks that can start at any moment (power-up, chase, boss): downloaded now, decoded when they play */
  warmMusic(names: MusicName[]) {
    if (typeof window === "undefined") return;
    for (const n of names) if (!this.buffers.has("music:" + n)) void preloader.want(BASE + musicFile(n), NEXT);
  }

  private families = new Map<string, Promise<Record<string, number>>>();
  /**
   * One sound family's files and their sizes (public/audio/families/<family>.json, written by
   * scripts/r2/asset-index.mjs): a small list per family, so it doesn't grow with every game on the site.
   */
  private files(family: string) {
    let p = this.families.get(family);
    if (!p) {
      p = fetchAsset(`${BASE}families/${family}.json`, NEXT)
        .then((b) => (b ? (JSON.parse(new TextDecoder().decode(b)) as Record<string, number>) : {}))
        .catch(() => ({}));
      this.families.set(family, p);
    }
    return p;
  }

  /**
   * A game's whole sound family in the background ("dash" → every sfx_dash_*, voice_dash_*, music_dash_* file):
   * its sounds are downloaded and decoded, its music downloaded (smallest first) so every later level starts
   * without waiting. "menu" (the game page, before Play) only downloads the sounds and the menu music; "calm"
   * (while the game's code is still loading) only the menu music, so it doesn't slow the code down.
   */
  warmFamily(family: string, mode: "all" | "menu" | "calm" = "all") {
    const calmOnly = mode !== "all";
    if (typeof window === "undefined" || !family) return;
    void this.files(family).then((all) => {
      const re = new RegExp(`^arcade/(sfx|voice|music)_${family}_`);
      const mine = Object.keys(all).filter((f) => re.test(f)).sort((a, b) => all[a] - all[b]);
      for (const f of mine) {
        const name = f.slice(7, -4);
        if (name.startsWith("music_")) {
          if (calmOnly && !name.endsWith("_calm")) continue;
          const key = "music:a:" + name.slice(6);
          if (!this.buffers.has(key) && !this.loading.has(key)) void preloader.want(BASE + f, calmOnly ? NEXT : LATER);
        } else if (mode === "calm") {
          continue;
        } else if (calmOnly) {
          void preloader.want(BASE + f, LATER);
        } else {
          const key = "sfx:" + (name.startsWith("voice_") ? "v:" + name.slice(6) : "a:" + name.slice(4));
          void this.load(key, f, NEXT);
        }
      }
    });
  }

  /** load sounds (and music) ahead of time: at NOW the loading screen waits for them; NEXT loads them as soon as a
   *  slot is free (a game's in-play sounds while its menu is up) */
  preload(sfx: Sound[], music: MusicName[] = [], onProgress?: (p: number) => void, pri: Priority = NOW) {
    const jobs = [...sfx.map((s) => this.load("sfx:" + s, sfxFile(s), pri)), ...music.map((m) => this.load("music:" + m, musicFile(m), pri))];
    let done = 0;
    return Promise.all(jobs.map((j) => j.then((r) => { done++; onProgress?.(done / jobs.length); return r; })));
  }

  play(name: Sound, o: SfxOptions = {}) {
    const ctx = this.ensure();
    if (!ctx || this.vol.muted) return;
    if (name.startsWith("v:") && !this.vol.charVoices) return;
    const buf = this.buffers.get("sfx:" + name);
    if (!buf) { void this.load("sfx:" + name, sfxFile(name)); return; }
    // a voice budget: the same sound at most every 35 ms (a coin streak), and only so many sounds at once
    const nowMs = performance.now();
    if (nowMs - (this.lastPlay.get(name) ?? -1e9) < 35 && !o.delay) return;
    if (this.voices >= (this.lite ? 10 : 24)) return;
    this.lastPlay.set(name, nowMs);
    const when = ctx.currentTime + Math.max(0, o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate ?? 1;
    this.voices++; src.onended = () => { this.voices--; };
    const g = ctx.createGain();
    g.gain.value = o.gain ?? 1;
    let node: AudioNode = src.connect(g);
    if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      node = node.connect(p);
    }
    node.connect(this.sfxBus);
    const send = o.reverb ?? 0.18;
    if (send > 0 && !this.lite) {
      const sg = ctx.createGain(); sg.gain.value = send * this.vol.sfx;
      node.connect(sg).connect(this.reverbIn);
    }
    src.start(when);
    if (o.duck !== false && this.music) {
      const amt = 1 - 0.4 * Math.min(1, (o.gain ?? 1) * 1.2);
      const dg = this.duckGain.gain;
      dg.cancelScheduledValues(when);
      dg.setTargetAtTime(amt, when, 0.015);
      dg.setTargetAtTime(1, when + Math.min(0.5, buf.duration / (o.rate ?? 1)), 0.18);
    }
  }

  /** a clean musical tone (Simon pads, stepping stones): soft triangle + bell overtone */
  tone(freq: number, dur = 0.35, o: { gain?: number; pan?: number; delay?: number; wave?: OscillatorType } = {}) {
    const ctx = this.ensure();
    if (!ctx || this.vol.muted) return;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const g = ctx.createGain();
    const peak = (o.gain ?? 0.5) * 0.6;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(peak * 0.55, t0 + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out: AudioNode = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); out = p; }
    out.connect(this.sfxBus);
    if (!this.lite) { const send = ctx.createGain(); send.gain.value = 0.25 * this.vol.sfx; out.connect(send).connect(this.reverbIn); }
    const a = ctx.createOscillator(); a.type = o.wave ?? "triangle"; a.frequency.value = freq;
    const b = ctx.createOscillator(); b.type = "sine"; b.frequency.value = freq * 2;
    const bg = ctx.createGain(); bg.gain.value = 0.25;
    a.connect(g); b.connect(bg).connect(g);
    a.start(t0); b.start(t0); a.stop(t0 + dur + 0.05); b.stop(t0 + dur + 0.05);
    if (this.music) { const dg = this.duckGain.gain; dg.cancelScheduledValues(t0); dg.setTargetAtTime(0.55, t0, 0.02); dg.setTargetAtTime(1, t0 + dur, 0.2); }
  }

  private want: string | null = null;

  async playMusic(name: MusicName | null, fade = 0.35) {
    // music belongs to the games only: the site pages (home, game pages, lists) stay silent
    if (name && typeof window !== "undefined" && !/^\/play(\/|$)/.test(window.location.pathname)) { this.stopMusic(fade); return; }
    if (this.want === name) return;
    this.want = name;
    const ctx = this.ensure();
    if (!ctx) return;
    this.fadeOut(fade);
    if (!name) return;
    const buf = await this.load("music:" + name, musicFile(name));
    if (!buf || !this.ctx || this.want !== name) return;
    this.fadeOut(fade);
    const meta = MUSIC_META[name] ?? { loop: buf.duration - 1.5 };
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(meta.gain ?? 1, ctx.currentTime + Math.max(0.02, fade));
    gain.connect(this.musicBus);
    const loop = Math.min(meta.loop, buf.duration - 0.05);
    const state = { name, gain, next: ctx.currentTime + 0.03, sources: [] as AudioBufferSourceNode[], timer: 0 };
    const schedule = () => {
      if (!this.ctx) return;
      while (state.next < this.ctx.currentTime + 1.2) {
        const s = this.ctx.createBufferSource();
        s.buffer = buf; s.connect(gain); s.start(state.next);
        state.sources.push(s);
        s.onended = () => { state.sources = state.sources.filter((x) => x !== s); };
        state.next += loop;
      }
    };
    schedule();
    state.timer = window.setInterval(schedule, 300);
    this.music = state;
  }

  stopMusic(fade = 0.35) {
    this.want = null;
    this.fadeOut(fade);
  }

  private fadeOut(fade: number) {
    const m = this.music;
    if (!m || !this.ctx) { this.music = null; return; }
    this.music = null;
    window.clearInterval(m.timer);
    const now = this.ctx.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setValueAtTime(Math.max(0.0001, m.gain.gain.value), now);
    m.gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, fade));
    for (const s of m.sources) { try { s.stop(now + fade + 0.05); } catch { /* already stopped */ } }
    window.setTimeout(() => m.gain.disconnect(), (fade + 0.2) * 1000);
  }

  get musicName() { return this.want; }
  /** raw bus inputs for real-time synths (racing engines etc.); call ensure() first */
  /** dip whatever music is playing (file or live engine) for a while, e.g. under a voice line */
  duckFor(seconds: number, level = 0.4) {
    const c = this.ctx; if (!c || !this.duckGain) return;
    const t0 = c.currentTime, dg = this.duckGain.gain;
    dg.cancelScheduledValues(t0); dg.setTargetAtTime(level, t0, 0.05); dg.setTargetAtTime(1, t0 + seconds, 0.35);
  }
  get sfxOut(): AudioNode | null { return this.ctx ? this.sfxBus : null; }
  /** music bus input (volume + mute + ducking apply) for real-time music engines (Sky Roll) */
  get musicOut(): AudioNode | null { return this.ctx ? this.musicBus : null; }
  get reverbOut(): AudioNode | null { return this.ctx ? this.reverbIn : null; }
  get isMuted() { return this.vol.muted; }

  // ---------------------------------------------------------------- spoken voice-over (device voice)
  private voice: SpeechSynthesisVoice | null = null;
  private voiceCount = -1;
  private voicePref = "";
  private voicesBound = false;

  /** English voices, best-sounding first (natural/neural voices beat the old robotic ones) */
  voiceList(): SpeechSynthesisVoice[] {
    if (typeof window === "undefined" || !window.speechSynthesis) return [];
    const all = window.speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
    const score = (v: SpeechSynthesisVoice) => {
      const n = v.name;
      let s = 0;
      if (/natural|neural/i.test(n)) s += 100;
      if (/online/i.test(n)) s += 40;
      if (/enhanced|premium|siri/i.test(n)) s += 60;
      if (/^Google US English$|Google UK English Female/i.test(n)) s += 55;
      if (/(Ana|Aria|Jenny|Emma|Michelle|Ava|Samantha|Allison|Susan|Karen|Moira|Tessa|Serena|Libby|Sonia|Neerja)/i.test(n)) s += 30;
      if (/Ana/i.test(n)) s += 15; // child voice — perfect for a kids game
      if (/(David|Mark|Zira|George|Hazel|Fred|Albert|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Zarvox|Trinoids|Whisper|Junior|Ralph|Bad News|Good News)/i.test(n) && !/natural|online/i.test(n)) s -= 80;
      if (/en[-_]US/i.test(v.lang)) s += 8; else if (/en[-_](GB|IN|AU)/i.test(v.lang)) s += 5;
      if (v.localService === false) s += 5;
      return s;
    };
    return all.sort((a, b) => score(b) - score(a));
  }

  /** "" = automatic best voice */
  setVoicePreference(name: string) { this.voicePref = name; this.voice = null; this.voiceCount = -1; }

  private pickVoice() {
    if (typeof window === "undefined" || !window.speechSynthesis) return null;
    if (!this.voicesBound) {
      this.voicesBound = true;
      window.speechSynthesis.addEventListener?.("voiceschanged", () => { this.voice = null; this.voiceCount = -1; });
    }
    const list = this.voiceList();
    if (this.voice && list.length === this.voiceCount) return this.voice;
    this.voiceCount = list.length;
    this.voice = (this.voicePref && list.find((v) => v.name === this.voicePref)) || list[0] || null;
    return this.voice;
  }

  /** Speak a short line (announcer / character). Silently does nothing if voices are off or unsupported. */
  say(text: string, o: SayOptions = {}) {
    if (typeof window === "undefined" || !window.speechSynthesis || this.vol.muted || !this.vol.voice || this.pausedByGame) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pickVoice();
    if (v) u.voice = v;
    u.lang = v?.lang ?? "en-US";
    const natural = !!v && /natural|neural|online|enhanced|premium|Google/i.test(v.name);
    // natural voices sound best near their own pitch; older voices get a small cheerful lift
    const p = o.pitch ?? 1.2;
    u.pitch = Math.max(0.5, Math.min(2, natural ? 1 + (p - 1) * 0.25 : Math.min(1.25, p)));
    u.rate = Math.max(0.6, Math.min(1.6, o.rate ?? 1.0));
    u.volume = Math.min(1, this.vol.master * this.vol.sfx * 1.1);
    synth.speak(u);
  }
}

/** One engine per page. When this module is hot-reloaded in development, the previous engine
 *  (and any music it is still looping) is shut down first so nothing keeps playing in the background. */
const G = globalThis as unknown as { __momoAudio?: { ctx?: AudioContext | null; music?: { timer?: number } | null } };
if (G.__momoAudio) {
  const old = G.__momoAudio;
  try { if (old.music?.timer) window.clearInterval(old.music.timer); } catch { /* ignore */ }
  try { void old.ctx?.close(); } catch { /* ignore */ }
}
export const audio = new AudioEngine();
if (typeof window !== "undefined") G.__momoAudio = audio as unknown as typeof G.__momoAudio;
