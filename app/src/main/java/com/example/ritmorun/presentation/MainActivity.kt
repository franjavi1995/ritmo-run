package com.example.ritmorun.presentation

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.lifecycle.lifecycleScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material.ScalingLazyColumn
import androidx.wear.compose.material.Text as WearText
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.rememberScalingLazyListState
import androidx.wear.compose.material.Button as WearButton
import androidx.wear.tooling.preview.devices.WearDevices
import com.example.ritmorun.presentation.theme.RitmoRunTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var locationManager: LocationManager
    private var locationListener: LocationListener? = null

    private var hasLocationPermission by mutableStateOf(false)
    private var isRunning by mutableStateOf(false)
    private var totalDistanceMeters by mutableStateOf(0f)
    private var elapsedSeconds by mutableStateOf(0)
    private var currentPaceSeconds by mutableStateOf<Float?>(null)
    private var currentStatus by mutableStateOf("Esperando inicio")
    private var currentMode by mutableStateOf("Sin GPX")
    private var lastLocation: Location? = null

    private val requestPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasLocationPermission = granted
        if (granted) {
            currentStatus = "Permiso GPS concedido"
            if (isRunning) {
                startLocationUpdates()
            }
        } else {
            currentStatus = "Permiso GPS denegado"
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        hasLocationPermission = hasLocationPermission()

        setContent {
            RitmoRunTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    RunScreen(
                        currentMode = currentMode,
                        distanceKm = totalDistanceMeters / 1000f,
                        elapsedSeconds = elapsedSeconds,
                        currentPaceSeconds = currentPaceSeconds,
                        currentStatus = currentStatus,
                        isRunning = isRunning,
                        hasLocationPermission = hasLocationPermission,
                        onToggleMode = this::toggleMode,
                        onRequestPermission = this::requestLocationPermission,
                        onStartStop = this::toggleRun
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        stopLocationUpdates()
    }

    private fun hasLocationPermission(): Boolean {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    }

    private fun requestLocationPermission() {
        if (!hasLocationPermission) {
            requestPermissionLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
        }
    }

    private fun toggleMode() {
        currentMode = if (currentMode == "Sin GPX") "Con GPX" else "Sin GPX"
        currentStatus = "Modo seleccionado: $currentMode"
    }

    private fun toggleRun() {
        if (isRunning) {
            stopRun()
        } else {
            startRun()
        }
    }

    private fun startRun() {
        if (!hasLocationPermission) {
            requestLocationPermission()
            return
        }
        if (!locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            currentStatus = "Activa el GPS en el reloj"
            return
        }
        isRunning = true
        totalDistanceMeters = 0f
        elapsedSeconds = 0
        currentPaceSeconds = null
        lastLocation = null
        currentStatus = "Buscando señal GPS..."
        startLocationUpdates()
        startTimer()
    }

    private fun stopRun() {
        isRunning = false
        stopLocationUpdates()
        currentStatus = "Carrera finalizada"
    }

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        if (!hasLocationPermission) return
        stopLocationUpdates()

        locationListener = LocationListener { location ->
            val previous = lastLocation
            if (previous != null) {
                val distance = previous.distanceTo(location)
                totalDistanceMeters += distance
                val timeDiff = (location.time - previous.time) / 1000f
                if (distance > 0 && timeDiff > 0) {
                    val pace = timeDiff / (distance / 1000f)
                    currentPaceSeconds = pace
                }
            }
            lastLocation = location
            if (currentPaceSeconds != null) {
                currentStatus = "GPS activo"
            }
        }

        locationManager.requestLocationUpdates(
            LocationManager.GPS_PROVIDER,
            2000L,
            0.5f,
            locationListener!!,
            mainLooper
        )
    }

    private fun stopLocationUpdates() {
        locationListener?.let {
            locationManager.removeUpdates(it)
        }
        locationListener = null
    }

    private fun startTimer() {
        lifecycleScope.launch {
            while (isRunning) {
                delay(1000L)
                elapsedSeconds += 1
            }
        }
    }
}

@Composable
fun RunScreen(
    currentMode: String,
    distanceKm: Float,
    elapsedSeconds: Int,
    currentPaceSeconds: Float?,
    currentStatus: String,
    isRunning: Boolean,
    hasLocationPermission: Boolean,
    onToggleMode: () -> Unit,
    onRequestPermission: () -> Unit,
    onStartStop: () -> Unit
) {
    val listState = rememberScalingLazyListState()

    ScalingLazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        state = listState,
        contentPadding = PaddingValues(8.dp)
    ) {
        item {
            TimeText()
        }
        item {
            WearText(
                modifier = Modifier.fillMaxWidth(),
                text = "RitmoRun",
                style = MaterialTheme.typography.titleLarge,
                textAlign = TextAlign.Center
            )
        }
        item {
            WearText(text = "Modo: $currentMode")
        }
        item {
            WearButton(onClick = onToggleMode) {
                WearText(text = if (currentMode == "Sin GPX") "Cambiar a Con GPX" else "Cambiar a Sin GPX")
            }
        }
        item {
            WearText(text = "Distancia: ${String.format("%.2f", distanceKm)} km")
        }
        item {
            WearText(text = "Tiempo: ${formatTime(elapsedSeconds)}")
        }
        item {
            WearText(text = "Ritmo: ${currentPaceSeconds?.let { formatPace(it) } ?: "--:--"}")
        }
        item {
            WearText(text = "Objetivo: 06:00 / km")
        }
        item {
            WearText(text = "Estado: $currentStatus")
        }
        item {
            Button(
                onClick = {
                    if (!hasLocationPermission) {
                        onRequestPermission()
                    } else {
                        onStartStop()
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(text = if (isRunning) "Finalizar carrera" else "Iniciar carrera")
            }
        }
    }
}

fun formatTime(seconds: Int): String {
    val mins = seconds / 60
    val secs = seconds % 60
    return "%02d:%02d".format(mins, secs)
}

fun formatPace(seconds: Float): String {
    val mins = seconds.toInt() / 60
    val secs = seconds.toInt() % 60
    return "%02d:%02d".format(mins, secs)
}

@Preview(device = WearDevices.SMALL_ROUND, showSystemUi = true)
@Composable
fun DefaultPreview() {
    RitmoRunTheme {
        RunScreen(
            currentMode = "Sin GPX",
            distanceKm = 0f,
            elapsedSeconds = 0,
            currentPaceSeconds = null,
            currentStatus = "Esperando inicio",
            isRunning = false,
            hasLocationPermission = false,
            onToggleMode = {},
            onRequestPermission = {},
            onStartStop = {}
        )
    }
}
