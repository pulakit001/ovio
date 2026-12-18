package com.ovio.transcribe.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import com.ovio.transcribe.MainViewModel
import com.ovio.transcribe.data.AppCfg
import com.ovio.transcribe.data.Folder
import com.ovio.transcribe.data.LibraryStore
import com.ovio.transcribe.data.Recording
import com.ovio.transcribe.ui.theme.LocalOvio
import com.ovio.transcribe.ui.theme.OvioPalette
import kotlinx.coroutines.delay
import kotlin.math.max

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LibraryScreen(
    vm: MainViewModel,
    onReplayIntro: () -> Unit,
) {
    val pal = LocalOvio.current
    val folders by vm.folders.collectAsState()
    val recs by vm.recs.collectAsState()
    val cfg by vm.cfg.collectAsState()
    val recording by vm.recording.collectAsState()
    val noteBusy by vm.noteBusy.collectAsState()
    val clip = LocalClipboardManager.current

    var query by remember { mutableStateOf("") }
    var currentFolderId by remember { mutableStateOf<String?>(null) }
    var detailId by remember { mutableStateOf<String?>(null) }
    var detailTab by remember { mutableStateOf("notes") }
    var settingsOpen by remember { mutableStateOf(false) }
    var recorderOpen by remember { mutableStateOf(false) }
    var recorderFolderId by remember { mutableStateOf<String?>(null) }
    var sheetOpen by remember { mutableStateOf(false) }
    var sheetKind by remember { mutableStateOf("folder") }
    var moveId by remember { mutableStateOf<String?>(null) }
    var deleteFolderId by remember { mutableStateOf<String?>(null) }
    var renameFolderId by remember { mutableStateOf<String?>(null) }
    var renameRecId by remember { mutableStateOf<String?>(null) }
    var deleteRecId by remember { mutableStateOf<String?>(null) }

    // Screen bounds of tour targets.
    var settingsBounds by remember { mutableStateOf<Rect?>(null) }
    var searchBounds by remember { mutableStateOf<Rect?>(null) }
    var folderBounds by remember { mutableStateOf<Rect?>(null) }
    var recordBounds by remember { mutableStateOf<Rect?>(null) }
    val showTour = !cfg.seenTour && currentFolderId == null && detailId == null &&
        !settingsOpen && !recorderOpen && !sheetOpen

    var lastFolder by remember { mutableStateOf<Folder?>(null) }
    var lastRec by remember { mutableStateOf<Recording?>(null) }
    val openFolder = folders.firstOrNull { it.id == currentFolderId }
    val openRec = recs.firstOrNull { it.id == detailId }
    LaunchedEffect(openFolder) { if (openFolder != null) lastFolder = openFolder }
    LaunchedEffect(openRec) { if (openRec != null) lastRec = openRec }
    val displayFolder = openFolder ?: lastFolder
    val displayRec = openRec ?: lastRec

    fun closeSheet() {
        sheetOpen = false
    }

    fun closeRecorder() {
        if (recording) vm.toggleRecording(true)
        recorderOpen = false
    }

    fun copyText(label: String, text: String) {
        clip.setText(AnnotatedString(text))
        vm.notify(label)
    }

    // Back handling, innermost layer first.
    BackHandler(enabled = currentFolderId != null) { currentFolderId = null }
    BackHandler(enabled = detailId != null) { detailId = null }
    BackHandler(enabled = settingsOpen) { settingsOpen = false }
    BackHandler(enabled = recorderOpen) { closeRecorder() }
    BackHandler(enabled = sheetOpen) { closeSheet() }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .ovioBg(pal),
    ) {
        // -------------------------------------------------------------- //
        // Library content
        // -------------------------------------------------------------- //
        val trimmedQuery = query.trim()
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(top = 18.dp, bottom = 150.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Library",
                    fontSize = 44.sp,
                    lineHeight = 48.sp,
                    letterSpacing = (-1.8).sp,
                    color = pal.ink,
                    modifier = Modifier.riseIn(index = 0, enabled = cfg.motion),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CircleButton(
                        icon = Icons.Outlined.Tune,
                        bg = pal.panel,
                        fg = pal.ink,
                        contentDescription = "Settings",
                        onClick = { settingsOpen = true },
                        modifier = Modifier.onGloballyPositioned { settingsBounds = it.boundsInRoot() },
                    )
                    CircleButton(
                        icon = Icons.Filled.Add,
                        bg = pal.panel,
                        fg = pal.ink,
                        contentDescription = "New folder",
                        onClick = {
                            sheetKind = "folder"
                            moveId = null
                            sheetOpen = true
                        },
                    )
                }
            }

            Spacer(Modifier.height(18.dp))

            // Search
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .onGloballyPositioned { searchBounds = it.boundsInRoot() }
                    .clip(RoundedCornerShape(18.dp))
                    .background(pal.panel)
                    .padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    imageVector = Icons.Outlined.Search,
                    contentDescription = null,
                    tint = pal.mute,
                    modifier = Modifier.size(18.dp),
                )
                Spacer(Modifier.width(10.dp))
                Box(
                    modifier = Modifier.weight(1f),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (query.isEmpty()) {
                        Text(
                            text = "Search recordings and notes",
                            fontSize = 16.sp,
                            color = pal.mute,
                            maxLines = 1,
                        )
                    }
                    BasicTextField(
                        value = query,
                        onValueChange = { query = it },
                        singleLine = true,
                        textStyle = TextStyle(color = pal.ink, fontSize = 16.sp),
                        cursorBrush = SolidColor(pal.ink),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            Spacer(Modifier.height(22.dp))

            if (trimmedQuery.isEmpty()) {
                // Folder stack
                if (folders.isEmpty()) {
                    Text(
                        text = "No folders yet. Tap + to make your first one.",
                        fontSize = 17.sp,
                        lineHeight = 22.sp,
                        color = pal.mute,
                        modifier = Modifier.padding(top = 10.dp),
                    )
                } else {
                    OverlapColumn(overlap = 36.dp, modifier = Modifier.fillMaxWidth()) {
                        folders.forEachIndexed { i, folder ->
                            val list = recs.filter { it.folderId == folder.id }
                                .sortedByDescending { it.time }
                            FolderCard(
                                folder = folder,
                                recs = list,
                                index = i,
                                isLast = i == folders.lastIndex,
                                zIndex = i + 1f,
                                motion = cfg.motion,
                                onClick = { currentFolderId = folder.id },
                                onEdit = {
                                    renameFolderId = folder.id
                                    sheetKind = "renameFolder"
                                    sheetOpen = true
                                },
                                onDelete = {
                                    deleteFolderId = folder.id
                                    sheetKind = "deleteFolder"
                                    sheetOpen = true
                                },
                                modifier = if (i == 0) {
                                    Modifier.onGloballyPositioned { folderBounds = it.boundsInRoot() }
                                } else Modifier,
                            )
                        }
                    }
                }
            } else {
                // Search results
                val q = trimmedQuery.lowercase()
                val matches = recs
                    .filter { r ->
                        val f = folders.firstOrNull { it.id == r.folderId }
                        val haystack = listOfNotNull(
                            r.title,
                            r.text,
                            f?.name,
                            r.note?.body,
                        ).joinToString(" ").lowercase()
                        haystack.contains(q)
                    }
                    .sortedByDescending { it.time }
                if (matches.isEmpty()) {
                    Text(
                        text = "No recordings match \u201C$trimmedQuery\u201D.",
                        fontSize = 17.sp,
                        lineHeight = 22.sp,
                        color = pal.mute,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        matches.forEachIndexed { i, rec ->
                            val folder = folders.firstOrNull { it.id == rec.folderId }
                            RecordingRow(
                                rec = rec,
                                index = i,
                                panelBg = pal.panel,
                                ink = pal.ink,
                                showFolder = true,
                                folderName = folder?.name,
                                motion = cfg.motion,
                                onClick = {
                                    detailId = rec.id
                                    detailTab = "notes"
                                },
                                onEdit = {
                                    renameRecId = rec.id
                                    sheetKind = "renameRecording"
                                    sheetOpen = true
                                },
                                onDelete = {
                                    deleteRecId = rec.id
                                    sheetKind = "deleteRecording"
                                    sheetOpen = true
                                },
                            )
                        }
                    }
                }
            }
        }

        // -------------------------------------------------------------- //
        // Dock
        // -------------------------------------------------------------- //
        val overlayOpen = currentFolderId != null || detailId != null || settingsOpen
        AnimatedVisibility(
            visible = !overlayOpen && !recorderOpen,
            enter = fadeIn(tween(300)) + slideInVertically(tween(500, easing = FastOutSlowInEasing)) { it / 2 },
            exit = fadeOut(tween(200)) + slideOutVertically(tween(400, easing = FastOutSlowInEasing)) { it },
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 18.dp),
        ) {
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(99.dp))
                    .background(Color(0xFF17181B))
                    .padding(start = 24.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(text = "Library", fontSize = 15.sp, color = Color.White)
                Spacer(Modifier.width(28.dp))
                Box(
                    modifier = Modifier
                        .size(54.dp)
                        .onGloballyPositioned { recordBounds = it.boundsInRoot() }
                        .clip(CircleShape)
                        .background(pal.rec)
                        .clickable {
                            recorderFolderId = currentFolderId ?: folders.firstOrNull()?.id
                            recorderOpen = true
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        Modifier
                            .size(18.dp)
                            .clip(CircleShape)
                            .background(Color.White),
                    )
                }
            }
        }

        // -------------------------------------------------------------- //
        // Folder panel overlay
        // -------------------------------------------------------------- //
        AnimatedVisibility(
            visible = currentFolderId != null,
            enter = fadeIn(tween(250)) +
                scaleIn(initialScale = 0.94f, animationSpec = tween(450, easing = FastOutSlowInEasing)),
            exit = fadeOut(tween(220)) +
                scaleOut(targetScale = 0.96f, animationSpec = tween(260)),
            modifier = Modifier.fillMaxSize(),
        ) {
            displayFolder?.let { folder ->
                FolderPanel(
                    folder = folder,
                    recs = recs.filter { it.folderId == folder.id }.sortedByDescending { it.time },
                    motion = cfg.motion,
                    onBack = { currentFolderId = null },
                    onOpen = { id ->
                        detailId = id
                        detailTab = "notes"
                    },
                    onDelete = {
                        deleteFolderId = folder.id
                        sheetKind = "deleteFolder"
                        sheetOpen = true
                    },
                    onEdit = {
                        renameFolderId = folder.id
                        sheetKind = "renameFolder"
                        sheetOpen = true
                    },
                    onEditRec = { recId ->
                        renameRecId = recId
                        sheetKind = "renameRecording"
                        sheetOpen = true
                    },
                    onDeleteRec = { recId ->
                        deleteRecId = recId
                        sheetKind = "deleteRecording"
                        sheetOpen = true
                    },
                )
            }
        }

        // -------------------------------------------------------------- //
        // Detail overlay
        // -------------------------------------------------------------- //
        AnimatedVisibility(
            visible = detailId != null,
            enter = fadeIn(tween(250)) +
                scaleIn(initialScale = 0.94f, animationSpec = tween(450, easing = FastOutSlowInEasing)),
            exit = fadeOut(tween(220)) +
                scaleOut(targetScale = 0.96f, animationSpec = tween(260)),
            modifier = Modifier.fillMaxSize(),
        ) {
            displayRec?.let { rec ->
                val folder = folders.firstOrNull { it.id == rec.folderId }
                DetailOverlay(
                    rec = rec,
                    folder = folder,
                    tab = detailTab,
                    cfg = cfg,
                    pal = pal,
                    onTab = { detailTab = it },
                    onBack = { detailId = null },
                    onMore = {
                        moveId = rec.id
                        sheetKind = "move"
                        sheetOpen = true
                    },
                    onRename = {
                        renameRecId = rec.id
                        sheetKind = "renameRecording"
                        sheetOpen = true
                    },
                    noteBusy = rec.id in noteBusy,
                    onGenerate = { vm.generateNote(rec.id) },
                    onCopy = { label, text -> copyText(label, text) },
                    onSaveFile = {
                        vm.saveTextToDownloads(rec.text)
                    },
                )
            }
        }

        // -------------------------------------------------------------- //
        // Settings overlay
        // -------------------------------------------------------------- //
        AnimatedVisibility(
            visible = settingsOpen,
            enter = fadeIn(tween(250)) +
                scaleIn(initialScale = 0.96f, animationSpec = tween(420, easing = FastOutSlowInEasing)),
            exit = fadeOut(tween(220)) +
                scaleOut(targetScale = 0.97f, animationSpec = tween(260)),
            modifier = Modifier.fillMaxSize(),
        ) {
            SettingsScreen(
                vm = vm,
                onBack = { settingsOpen = false },
                onReplayIntro = {
                    settingsOpen = false
                    onReplayIntro()
                },
            )
        }

        // -------------------------------------------------------------- //
        // Sheets
        // -------------------------------------------------------------- //
        AnimatedVisibility(
            visible = sheetOpen,
            enter = fadeIn(tween(250)),
            exit = fadeOut(tween(250)),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.4f))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = { closeSheet() },
                    ),
            )
        }
        AnimatedVisibility(
            visible = sheetOpen,
            enter = slideInVertically(tween(420, easing = FastOutSlowInEasing)) { it },
            exit = slideOutVertically(tween(320, easing = FastOutSlowInEasing)) { it },
            modifier = Modifier.align(Alignment.BottomCenter),
        ) {
            if (sheetKind == "folder") {
                NewFolderSheet(
                    onCreate = { name, color ->
                        vm.addFolder(name, color)
                        closeSheet()
                        vm.notify("Folder created")
                    },
                    onCancel = { closeSheet() },
                )
            } else if (sheetKind == "deleteFolder") {
                val folder = folders.firstOrNull { it.id == deleteFolderId }
                if (folder != null) {
                    val count = recs.count { it.folderId == folder.id }
                    DeleteFolderSheet(
                        folder = folder,
                        count = count,
                        onConfirm = {
                            vm.deleteFolder(folder.id)
                            if (currentFolderId == folder.id) currentFolderId = null
                            closeSheet()
                            vm.notify("Folder deleted")
                        },
                        onCancel = { closeSheet() },
                    )
                }
            } else if (sheetKind == "renameFolder") {
                val folder = folders.firstOrNull { it.id == renameFolderId }
                if (folder != null) {
                    RenameFolderSheet(
                        folder = folder,
                        onRename = { name ->
                            vm.renameFolder(folder.id, name)
                            closeSheet()
                            vm.notify("Folder renamed")
                        },
                        onCancel = { closeSheet() },
                    )
                }
            } else if (sheetKind == "renameRecording") {
                val rec = recs.firstOrNull { it.id == renameRecId }
                if (rec != null) {
                    RenameRecordingSheet(
                        rec = rec,
                        onRename = { title ->
                            vm.renameRecording(rec.id, title)
                            closeSheet()
                            vm.notify("Recording renamed")
                        },
                        onCancel = { closeSheet() },
                    )
                }
            } else if (sheetKind == "deleteRecording") {
                val rec = recs.firstOrNull { it.id == deleteRecId }
                if (rec != null) {
                    DeleteRecordingSheet(
                        rec = rec,
                        onConfirm = {
                            vm.deleteRecording(rec.id)
                            closeSheet()
                            if (detailId == rec.id) detailId = null
                            vm.notify("Recording deleted")
                        },
                        onCancel = { closeSheet() },
                    )
                }
            } else {
                val rec = recs.firstOrNull { it.id == moveId }
                if (rec != null) {
                    MoveSheet(
                        rec = rec,
                        folders = folders,
                        onPick = { folderId ->
                            vm.moveRecording(rec.id, folderId)
                            closeSheet()
                            val name = folders.firstOrNull { it.id == folderId }?.name ?: "folder"
                            vm.notify("Moved to $name")
                        },
                        onRename = { title ->
                            vm.renameRecording(rec.id, title)
                            closeSheet()
                            vm.notify("Recording renamed")
                        },
                        onDelete = {
                            vm.deleteRecording(rec.id)
                            closeSheet()
                            if (detailId == rec.id) detailId = null
                            vm.notify("Recording deleted")
                        },
                    )
                }
            }
        }

        // -------------------------------------------------------------- //
        // Recorder overlay
        // -------------------------------------------------------------- //
        AnimatedVisibility(
            visible = recorderOpen,
            enter = slideInVertically(tween(500, easing = FastOutSlowInEasing)) { it } +
                fadeIn(tween(260)),
            exit = slideOutVertically(tween(420, easing = FastOutSlowInEasing)) { it } +
                fadeOut(tween(240)),
            modifier = Modifier.fillMaxSize(),
        ) {
            RecorderScreen(
                vm = vm,
                initialFolderId = recorderFolderId,
                onClose = { closeRecorder() },
                onSaved = { id ->
                    recorderOpen = false
                    detailId = id
                    detailTab = "notes"
                },
                onOpenSettings = {
                    recorderOpen = false
                    settingsOpen = true
                },
            )
        }

        // -------------------------------------------------------------- //
        // First-run guided tour
        // -------------------------------------------------------------- //
        if (showTour) {
            val steps = buildList {
                add(
                    TourStep(
                        title = "Settings",
                        body = "Tap this icon to pick the model, language, notes engine and theme.",
                        target = settingsBounds,
                    )
                )
                add(
                    TourStep(
                        title = "Search",
                        body = "Search all recordings and AI notes by any word.",
                        target = searchBounds,
                    )
                )
                if (folderBounds != null) {
                    add(
                        TourStep(
                            title = "Folders",
                            body = "Tap a folder to open it. Tap the pencil to rename it. Tap the bin to delete it.",
                            target = folderBounds,
                        )
                    )
                }
                add(
                    TourStep(
                        title = "Record",
                        body = "Tap the red button to record. Ovio writes live text and a note for you.",
                        target = recordBounds,
                    )
                )
            }
            TourOverlay(
                steps = steps,
                onDone = { vm.updateCfg { it.copy(seenTour = true) } },
            )
        }
    }
}

// ---------------------------------------------------------------------- //
// Building blocks
// ---------------------------------------------------------------------- //

@Composable
private fun OverlapColumn(
    overlap: Dp,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Layout(content = content, modifier = modifier) { measurables, constraints ->
        val placeables = measurables.map {
            it.measure(constraints.copy(minWidth = constraints.maxWidth))
        }
        val overlapPx = overlap.roundToPx()
        var y = 0
        val ys = placeables.mapIndexed { i, p ->
            val pos = y
            y += if (i == placeables.lastIndex) p.height else p.height - overlapPx
            pos
        }
        layout(constraints.maxWidth, max(0, y)) {
            placeables.forEachIndexed { i, p ->
                p.placeRelative(0, ys[i])
            }
        }
    }
}

@Composable
private fun FolderCard(
    folder: Folder,
    recs: List<Recording>,
    index: Int,
    isLast: Boolean,
    zIndex: Float,
    motion: Boolean,
    onClick: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val color = folderColor(folder.color)
    val ink = inkOn(folder.color)
    val totalDur = recs.sumOf { it.durSec }
    val last = recs.maxByOrNull { it.time }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .riseIn(key = folder.id, index = index, enabled = motion, distance = 90f)
            .graphicsZ(zIndex)
            .clip(RoundedCornerShape(32.dp))
            .background(color)
            .clickable(onClick = onClick)
            .padding(start = 22.dp, end = 22.dp, top = 22.dp, bottom = if (isLast) 24.dp else 58.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top,
        ) {
            Text(
                text = folder.name,
                fontSize = 32.sp,
                lineHeight = 34.sp,
                letterSpacing = (-1.3).sp,
                color = ink,
                modifier = Modifier.weight(1f),
            )
            Text(
                text = last?.let { agoText(it.time) } ?: "Empty",
                fontSize = 13.sp,
                color = ink.copy(alpha = 0.75f),
                modifier = Modifier.padding(top = 6.dp, start = 8.dp),
            )
        }
        Spacer(Modifier.height(14.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            FolderChip("${recs.size} recording${if (recs.size == 1) "" else "s"}", ink)
            if (recs.isNotEmpty()) FolderChip(fmtDur(totalDur), ink)
            Spacer(Modifier.weight(1f))
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(Color(0xFF17181B))
                    .clickable(onClick = onEdit),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Outlined.Edit,
                    contentDescription = "Rename folder",
                    tint = Color.White,
                    modifier = Modifier.size(16.dp),
                )
            }
            Spacer(Modifier.width(6.dp))
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(Color(0xFF17181B))
                    .clickable(onClick = onDelete),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Outlined.Delete,
                    contentDescription = "Delete folder",
                    tint = Color.White,
                    modifier = Modifier.size(17.dp),
                )
            }
            Spacer(Modifier.width(6.dp))
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(Color(0xFF17181B)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}

@Composable
private fun FolderChip(text: String, ink: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(99.dp))
            .border(1.dp, ink, RoundedCornerShape(99.dp))
            .padding(horizontal = 11.dp, vertical = 4.dp),
    ) {
        Text(text = text, fontSize = 13.sp, color = ink.copy(alpha = 0.85f))
    }
}

private fun Modifier.graphicsZ(z: Float): Modifier = this.zIndex(z)

@Composable
private fun RecordingRow(
    rec: Recording,
    index: Int,
    panelBg: Color,
    ink: Color,
    showFolder: Boolean,
    folderName: String?,
    motion: Boolean,
    onClick: () -> Unit,
    onEdit: (() -> Unit)? = null,
    onDelete: (() -> Unit)? = null,
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .riseIn(key = rec.id, index = index, enabled = motion, distance = 50f)
            .clip(RoundedCornerShape(24.dp))
            .background(panelBg)
            .clickable(onClick = onClick)
            .padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.Top) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = rec.title,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Medium,
                    letterSpacing = (-0.4).sp,
                    color = ink,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = buildString {
                        append(fmtDur(rec.durSec))
                        append(" · ")
                        append(agoText(rec.time))
                        if (showFolder && folderName != null) {
                            append(" · ")
                            append(folderName)
                        }
                    },
                    fontSize = 13.sp,
                    color = ink.copy(alpha = 0.65f),
                )
                MiniBars(
                    seed = rec.id,
                    color = ink,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp)
                        .height(20.dp),
                )
            }
            if (onEdit != null || onDelete != null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(start = 8.dp),
                ) {
                    if (onEdit != null) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .clickable(onClick = onEdit),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Edit,
                                contentDescription = "Rename recording",
                                tint = ink,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                    }
                    if (onDelete != null) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .clickable(onClick = onDelete),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Delete,
                                contentDescription = "Delete recording",
                                tint = ink,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                    }
                }
            } else if (rec.note != null) {
                Text(
                    text = "✦",
                    fontSize = 15.sp,
                    color = ink,
                    modifier = Modifier.padding(start = 12.dp),
                )
            }
        }
    }
}

@Composable
private fun FolderPanel(
    folder: Folder,
    recs: List<Recording>,
    motion: Boolean,
    onBack: () -> Unit,
    onOpen: (String) -> Unit,
    onDelete: () -> Unit,
    onEdit: () -> Unit,
    onEditRec: (String) -> Unit,
    onDeleteRec: (String) -> Unit,
) {
    val color = folderColor(folder.color)
    val ink = inkOn(folder.color)
    val rowBg = if (ink == Color.White) Color.White.copy(alpha = 0.16f)
    else Color.White.copy(alpha = 0.4f)
    val totalDur = recs.sumOf { it.durSec }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(color)
            .verticalScroll(rememberScrollState())
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp)
            .padding(top = 18.dp, bottom = 60.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircleButton(
                icon = Icons.AutoMirrored.Filled.ArrowBack,
                bg = Color(0xFF17181B),
                fg = Color.White,
                contentDescription = "Back",
                onClick = onBack,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CircleButton(
                    icon = Icons.Outlined.Edit,
                    bg = Color(0xFF17181B),
                    fg = Color.White,
                    contentDescription = "Rename folder",
                    onClick = onEdit,
                )
                CircleButton(
                    icon = Icons.Outlined.Delete,
                    bg = Color(0xFF17181B),
                    fg = Color.White,
                    contentDescription = "Delete folder",
                    onClick = onDelete,
                )
            }
        }
        Text(
            text = folder.name,
            fontSize = 44.sp,
            lineHeight = 46.sp,
            letterSpacing = (-2).sp,
            color = ink,
            modifier = Modifier.padding(top = 22.dp),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 16.dp, bottom = 22.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            FolderChip("${recs.size} recording${if (recs.size == 1) "" else "s"}", ink)
            if (recs.isNotEmpty()) FolderChip(fmtDur(totalDur), ink)
        }
        if (recs.isEmpty()) {
            Text(
                text = "Nothing here yet. Tap record to add the first one.",
                fontSize = 17.sp,
                lineHeight = 22.sp,
                color = ink.copy(alpha = 0.65f),
                modifier = Modifier.padding(top = 8.dp),
            )
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                recs.forEachIndexed { i, rec ->
                    RecordingRow(
                        rec = rec,
                        index = i,
                        panelBg = rowBg,
                        ink = ink,
                        showFolder = false,
                        folderName = null,
                        motion = motion,
                        onClick = { onOpen(rec.id) },
                        onEdit = { onEditRec(rec.id) },
                        onDelete = { onDeleteRec(rec.id) },
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DetailOverlay(
    rec: Recording,
    folder: Folder?,
    tab: String,
    cfg: AppCfg,
    pal: OvioPalette,
    onTab: (String) -> Unit,
    onBack: () -> Unit,
    onMore: () -> Unit,
    onRename: () -> Unit,
    noteBusy: Boolean,
    onGenerate: () -> Unit,
    onCopy: (String, String) -> Unit,
    onSaveFile: () -> Unit,
) {
    val baseColor = if (folder != null) folderColor(folder.color) else pal.card
    val ink = if (folder != null) inkOn(folder.color) else pal.ink
    val cardBg = if (ink == Color.White) Color.White.copy(alpha = 0.16f)
    else Color.White.copy(alpha = 0.4f)
    val scroll = rememberScrollState()

    LaunchedEffect(rec.id) { scroll.scrollTo(0) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(baseColor)
            .verticalScroll(scroll)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp)
            .padding(top = 18.dp, bottom = 80.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircleButton(
                icon = Icons.AutoMirrored.Filled.ArrowBack,
                bg = Color(0xFF17181B),
                fg = Color.White,
                contentDescription = "Back",
                onClick = onBack,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CircleButton(
                    icon = Icons.Outlined.Edit,
                    bg = Color(0xFF17181B),
                    fg = Color.White,
                    contentDescription = "Rename recording",
                    onClick = onRename,
                )
                CircleButton(
                    icon = Icons.Outlined.MoreHoriz,
                    bg = Color(0xFF17181B),
                    fg = Color.White,
                    contentDescription = "Options",
                    onClick = onMore,
                )
            }
        }
        Text(
            text = rec.title,
            fontSize = 44.sp,
            lineHeight = 46.sp,
            letterSpacing = (-2).sp,
            color = ink,
            modifier = Modifier.padding(top = 22.dp),
        )
        FlowRow(
            modifier = Modifier.padding(top = 16.dp, bottom = 22.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            FolderChip(fmtDur(rec.durSec), ink)
            FolderChip(agoText(rec.time), ink)
            if (folder != null) FolderChip(folder.name, ink)
        }

        // Segmented control
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(99.dp))
                .background(Color.Black.copy(alpha = if (pal.dark) 0.35f else 0.1f))
                .padding(4.dp),
        ) {
            listOf("notes" to "AI notes", "tx" to "Transcript").forEach { (key, label) ->
                val sel = tab == key
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .background(if (sel) Color(0xFF17181B) else Color.Transparent)
                        .clickable { onTab(key) }
                        .padding(horizontal = 18.dp, vertical = 9.dp),
                ) {
                    Text(
                        text = label,
                        fontSize = 15.sp,
                        color = if (sel) Color.White else ink.copy(alpha = 0.85f),
                    )
                }
            }
        }

        Spacer(Modifier.height(16.dp))

        // Content card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(cardBg)
                .padding(22.dp),
        ) {
            if (tab == "notes") {
                val note = rec.note
                if (note == null) {
                    Text(
                        text = if (noteBusy) "Writing AI notes…" else "No AI notes yet.",
                        fontFamily = noteFontFamily(cfg.font),
                        fontSize = (cfg.size * 1.3f).sp,
                        color = ink,
                    )
                    if (noteBusy) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "This can take a minute. Open Transcript to read what was said now.",
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = ink.copy(alpha = 0.75f),
                        )
                    } else {
                        Spacer(Modifier.height(10.dp))
                        OutlineAction("Generate AI notes", ink, onGenerate)
                    }
                } else {
                    val fs = cfg.size * 1.42f
                    Text(
                        text = note.body,
                        fontFamily = noteFontFamily(cfg.font),
                        fontSize = fs.sp,
                        lineHeight = (fs * 1.45f).sp,
                        fontWeight = FontWeight(cfg.weight),
                        letterSpacing = (-0.4).sp,
                        color = ink,
                        textAlign = if (cfg.align == "justify") TextAlign.Justify else TextAlign.Start,
                    )
                    if (noteBusy) {
                        Text(
                            text = "Writing AI notes… You can open Transcript to read what was said now.",
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = ink.copy(alpha = 0.75f),
                            modifier = Modifier.padding(top = 14.dp),
                        )
                    }
                    Row(
                        modifier = Modifier.padding(top = 22.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlineAction(if (noteBusy) "Writing…" else "Regenerate", ink, onGenerate)
                        OutlineAction(
                            "Copy notes",
                            ink,
                            { onCopy("Copied notes", rec.title + "\n\n" + note.body) },
                        )
                    }
                }
            } else {
                val fs = cfg.size * 1.05f
                Text(
                    text = rec.text,
                    fontFamily = noteFontFamily(cfg.font),
                    fontSize = fs.sp,
                    lineHeight = (fs * 1.5f).sp,
                    fontWeight = FontWeight(cfg.weight),
                    color = ink,
                    textAlign = if (cfg.align == "justify") TextAlign.Justify else TextAlign.Start,
                )
                Row(
                    modifier = Modifier.padding(top = 22.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlineAction("Copy transcript", ink, { onCopy("Copied transcript", rec.text) })
                    OutlineAction("Save file", ink, onSaveFile)
                }
            }
        }
    }
}

@Composable
private fun OutlineAction(text: String, ink: Color, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(99.dp))
            .border(1.dp, ink.copy(alpha = 0.85f), RoundedCornerShape(99.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 9.dp),
    ) {
        Text(text = text, fontSize = 14.sp, color = ink.copy(alpha = 0.85f))
    }
}

// ---------------------------------------------------------------------- //
// Bottom sheets
// ---------------------------------------------------------------------- //

@Composable
private fun GrabHandle() {
    val pal = LocalOvio.current
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 18.dp),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier
                .width(40.dp)
                .height(4.dp)
                .clip(RoundedCornerShape(4.dp))
                .background(pal.mute.copy(alpha = 0.4f)),
        )
    }
}

@Composable
private fun SheetButton(
    text: String,
    bg: Color,
    fg: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .height(54.dp)
            .clip(RoundedCornerShape(99.dp))
            .background(bg)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text = text, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = fg)
    }
}

@Composable
private fun NewFolderSheet(
    onCreate: (String, String) -> Unit,
    onCancel: () -> Unit,
) {
    val pal = LocalOvio.current
    var name by remember { mutableStateOf("") }
    var color by remember { mutableStateOf(LibraryStore.COLORS[4]) }
    val focus = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        delay(320)
        runCatching { focus.requestFocus() }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
            .background(pal.bg)
            .imePadding()
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 24.dp),
    ) {
        GrabHandle()
        Text(
            text = "New folder",
            fontSize = 26.sp,
            letterSpacing = (-1).sp,
            color = pal.ink,
            modifier = Modifier.padding(bottom = 14.dp),
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(pal.panel)
                .padding(horizontal = 16.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            if (name.isEmpty()) {
                Text(text = "Folder name", fontSize = 17.sp, color = pal.mute)
            }
            BasicTextField(
                value = name,
                onValueChange = { name = it.take(28) },
                singleLine = true,
                textStyle = TextStyle(color = pal.ink, fontSize = 17.sp),
                cursorBrush = SolidColor(pal.ink),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(focus),
            )
        }
        Row(
            modifier = Modifier.padding(top = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            LibraryStore.COLORS.forEach { c ->
                val sel = c == color
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(CircleShape)
                        .background(folderColor(c))
                        .then(
                            if (sel) Modifier.border(2.dp, pal.ink, CircleShape)
                            else Modifier
                        )
                        .clickable { color = c },
                )
            }
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 22.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            SheetButton(
                text = "Cancel",
                bg = pal.panel,
                fg = pal.ink,
                modifier = Modifier.weight(1f),
                onClick = onCancel,
            )
            SheetButton(
                text = "Create folder",
                bg = pal.ink,
                fg = pal.bg,
                modifier = Modifier.weight(1.6f),
                onClick = { onCreate(name, color) },
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DeleteFolderSheet(
    folder: Folder,
    count: Int,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
) {
    val pal = LocalOvio.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
            .background(pal.bg)
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 24.dp),
    ) {
        GrabHandle()
        Text(
            text = "Delete \u201C${folder.name}\u201D?",
            fontSize = 24.sp,
            lineHeight = 28.sp,
            letterSpacing = (-1).sp,
            color = pal.ink,
        )
        Text(
            text = if (count == 0) {
                "This folder is empty. It will be removed from your library."
            } else {
                "This also deletes ${count} recording${if (count == 1) "" else "s"} inside it. " +
                    "This cannot be undone."
            },
            fontSize = 14.sp,
            lineHeight = 20.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 8.dp, bottom = 8.dp),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            SheetButton(
                text = "Cancel",
                bg = pal.panel,
                fg = pal.ink,
                modifier = Modifier.weight(1f),
                onClick = onCancel,
            )
            SheetButton(
                text = "Delete folder",
                bg = pal.rec,
                fg = Color.White,
                modifier = Modifier.weight(1.6f),
                onClick = onConfirm,
            )
        }
    }
}

@Composable
private fun RenameFolderSheet(
    folder: Folder,
    onRename: (String) -> Unit,
    onCancel: () -> Unit,
) {
    val pal = LocalOvio.current
    var name by remember(folder.id) { mutableStateOf(folder.name) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) {
        delay(320)
        runCatching { focus.requestFocus() }
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
            .background(pal.bg)
            .imePadding()
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 24.dp),
    ) {
        GrabHandle()
        Text(
            text = "Rename folder",
            fontSize = 26.sp,
            letterSpacing = (-1).sp,
            color = pal.ink,
            modifier = Modifier.padding(bottom = 14.dp),
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(pal.panel)
                .padding(horizontal = 16.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            BasicTextField(
                value = name,
                onValueChange = { name = it.take(28) },
                singleLine = true,
                textStyle = TextStyle(color = pal.ink, fontSize = 17.sp),
                cursorBrush = SolidColor(pal.ink),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(focus),
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 22.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            SheetButton(
                text = "Cancel",
                bg = pal.panel,
                fg = pal.ink,
                modifier = Modifier.weight(1f),
                onClick = onCancel,
            )
            SheetButton(
                text = "Save name",
                bg = pal.ink,
                fg = pal.bg,
                modifier = Modifier.weight(1.6f),
                onClick = { onRename(name) },
            )
        }
    }
}

@Composable
private fun RenameRecordingSheet(
    rec: Recording,
    onRename: (String) -> Unit,
    onCancel: () -> Unit,
) {
    val pal = LocalOvio.current
    var name by remember(rec.id) { mutableStateOf(rec.title) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) {
        delay(320)
        runCatching { focus.requestFocus() }
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
            .background(pal.bg)
            .imePadding()
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 24.dp),
    ) {
        GrabHandle()
        Text(
            text = "Rename recording",
            fontSize = 26.sp,
            letterSpacing = (-1).sp,
            color = pal.ink,
            modifier = Modifier.padding(bottom = 14.dp),
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(pal.panel)
                .padding(horizontal = 16.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            BasicTextField(
                value = name,
                onValueChange = { name = it.take(60) },
                singleLine = true,
                textStyle = TextStyle(color = pal.ink, fontSize = 17.sp),
                cursorBrush = SolidColor(pal.ink),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(focus),
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 22.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            SheetButton(
                text = "Cancel",
                bg = pal.panel,
                fg = pal.ink,
                modifier = Modifier.weight(1f),
                onClick = onCancel,
            )
            SheetButton(
                text = "Save name",
                bg = pal.ink,
                fg = pal.bg,
                modifier = Modifier.weight(1.6f),
                onClick = { onRename(name) },
            )
        }
    }
}

@Composable
private fun DeleteRecordingSheet(
    rec: Recording,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
) {
    val pal = LocalOvio.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
            .background(pal.bg)
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 24.dp),
    ) {
        GrabHandle()
        Text(
            text = "Delete recording?",
            fontSize = 24.sp,
            lineHeight = 28.sp,
            letterSpacing = (-1).sp,
            color = pal.ink,
        )
        Text(
            text = "\u201C${rec.title}\u201D will be removed from your library. " +
                "This cannot be undone.",
            fontSize = 14.sp,
            lineHeight = 20.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 8.dp, bottom = 8.dp),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            SheetButton(
                text = "Cancel",
                bg = pal.panel,
                fg = pal.ink,
                modifier = Modifier.weight(1f),
                onClick = onCancel,
            )
            SheetButton(
                text = "Delete",
                bg = pal.rec,
                fg = Color.White,
                modifier = Modifier.weight(1.4f),
                onClick = onConfirm,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MoveSheet(
    rec: Recording,
    folders: List<Folder>,
    onPick: (String) -> Unit,
    onRename: (String) -> Unit,
    onDelete: () -> Unit,
) {
    val pal = LocalOvio.current
    var name by remember(rec.id) { mutableStateOf(rec.title) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
            .background(pal.bg)
            .imePadding()
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 24.dp),
    ) {
        GrabHandle()
        Text(
            text = "Recording name",
            fontSize = 13.sp,
            color = pal.mute,
            modifier = Modifier.padding(bottom = 8.dp),
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(50.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(pal.panel)
                    .padding(horizontal = 14.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                BasicTextField(
                    value = name,
                    onValueChange = { name = it.take(60) },
                    singleLine = true,
                    textStyle = TextStyle(color = pal.ink, fontSize = 16.sp),
                    cursorBrush = SolidColor(pal.ink),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            Box(
                modifier = Modifier
                    .height(50.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(pal.ink)
                    .clickable(enabled = name.trim().isNotEmpty() && name.trim() != rec.title) {
                        onRename(name)
                    }
                    .padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(text = "Rename", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = pal.bg)
            }
        }
        Text(
            text = "Move to folder",
            fontSize = 13.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 16.dp, bottom = 8.dp),
        )
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            folders.forEach { f ->
                val sel = f.id == rec.folderId
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .background(folderColor(f.color))
                        .then(
                            if (sel) Modifier.border(2.dp, pal.ink, RoundedCornerShape(99.dp))
                            else Modifier
                        )
                        .clickable { onPick(f.id) }
                        .padding(horizontal = 15.dp, vertical = 8.dp),
                ) {
                    Text(text = f.name, fontSize = 14.sp, color = inkOn(f.color))
                }
            }
        }
        Text(
            text = "Delete recording",
            fontSize = 16.sp,
            color = pal.rec,
            modifier = Modifier
                .padding(top = 18.dp)
                .clip(RoundedCornerShape(99.dp))
                .clickable(onClick = onDelete)
                .padding(vertical = 6.dp),
        )
    }
}
