/**
 * ============================================================================
 * ARCHIVO: App.tsx
 * PROPÓSITO: Configuración central de rutas del Sistema de Donaciones y
 *            Voluntariado.
 * ============================================================================
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Layouts
import PublicLayout from './components/layout/PublicLayout';
import AppLayout from './components/layout/AppLayout';

// Guards de rutas privadas
import RutasProtegidas from './components/guards/RutasProtegidas';
import RutasAdmin from './components/guards/RutasAdmin';

// Páginas
import Home from './pages/Home';
import Login from './pages/Login';
import Registro from './pages/Registro';
import UsuariosPage from './pages/UsuariosPage';
import DonacionesPage from './pages/DonacionesPage';
import BeneficiariosAyudasPage from './pages/BeneficiariosAyudasPage';
import CampanasPage from './pages/CampanasPage';
import Perfil from './pages/Perfil';
import Dashboard from './pages/Dashboard';
import SolicitarRecuperacion from './pages/SolicitarRecuperacion';
import ResetPassword from './pages/ResetPassword';

import VoluntariosLayout from './components/voluntarios/layout/VoluntariosLayout';
import VoluntariosIndexRedirect from './components/voluntarios/layout/VoluntariosIndexRedirect';
import RutasPorRol from './components/guards/RutasPorRol';

import SolicitudesPage from './pages/voluntarios/SolicitudesPage';
import SeguimientoPage from './pages/voluntarios/SeguimientoPage';
import DisponibilidadEquipoPage from './pages/voluntarios/DisponibilidadEquipoPage';
import AsistenciaPage from './pages/voluntarios/AsistenciaPage';
import GestionVoluntariosPage from './pages/voluntarios/GestionVoluntariosPage';
import MiDisponibilidadPage from './pages/voluntarios/MiDisponibilidadPage';
import RecojosDisponiblesPage from './pages/voluntarios/RecojosDisponiblesPage';
import ReportesNotificacionesPage from './pages/ReportesNotificacionesPage';
import CampanaNotificacionPage from './pages/sprint6/CampanaNotificacionPage';


function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* 1. PÚBLICO (LandingNavbar + Footer) */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
        </Route>

        {/* 2. AUTH (pantalla completa, sin chrome) */}
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/solicitar-recuperacion" element={<SolicitarRecuperacion />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* 3. PRIVADO (Navbar sidebar + Header) */}
        <Route element={<RutasProtegidas />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/perfil" element={<Perfil />} />
            <Route path="/donaciones" element={<DonacionesPage />} />
            <Route path="/beneficios" element={<BeneficiariosAyudasPage />} />
            <Route path="/campanas" element={<CampanasPage />} />
            {/* Sprint 6: destino contextual de notificaciones de campaña */}
            <Route path="/sprint6/campanas/:id" element={<CampanaNotificacionPage />} />

            <Route element={<RutasPorRol roles={['Administrador', 'Admin', 'Coordinador', 'Donante', 'Voluntario', 'Beneficiario']} />}>
              <Route path="/reportes" element={<ReportesNotificacionesPage />} />
            </Route>

            {/* SECCIÓN 5: MI DISPONIBILIDAD (Voluntario / Coordinador) */}
            <Route element={<RutasPorRol roles={['Voluntario', 'Empleado', 'Coordinador']} />}>
              <Route path="/mi-disponibilidad" element={<MiDisponibilidadPage />} />
            </Route>

            {/* ITERACIÓN 4: GESTIÓN DE VOLUNTARIOS */}
            <Route path="/voluntarios" element={<VoluntariosLayout />}>
              <Route index element={<VoluntariosIndexRedirect />} />
              {/* Solicitudes: administrador o coordinador */}
              <Route element={<RutasPorRol roles={['Administrador', 'Admin', 'Coordinador']} />}>
                <Route path="solicitudes" element={<SolicitudesPage />} />
              </Route>

              {/* Seguimiento general: administrador */}
              <Route element={<RutasPorRol roles={['Administrador', 'Admin']} />}>
                <Route path="seguimiento" element={<SeguimientoPage />} />
              </Route>

              {/* Coordinador y Administrador */}
              <Route element={<RutasPorRol roles={['Administrador', 'Admin', 'Coordinador']} />}>
                <Route path="asistencia" element={<AsistenciaPage />} />
                <Route path="gestion" element={<GestionVoluntariosPage />} />
              </Route>

              {/* Coordinador */}
              <Route element={<RutasPorRol roles={['Coordinador']} />}>
                <Route
                  path="disponibilidad-equipo"
                  element={<DisponibilidadEquipoPage />}
                />
              </Route>

              {/* Voluntario: aceptación y seguimiento de recojos */}
              <Route element={<RutasPorRol roles={['Voluntario']} />}>
                <Route path="recojos" element={<RecojosDisponiblesPage />} />
              </Route>

              {/* Voluntario / Coordinador (Sección 5) */}
              <Route element={<RutasPorRol roles={['Voluntario', 'Empleado', 'Coordinador']} />}>
                <Route
                  path="mi-disponibilidad"
                  element={<MiDisponibilidadPage />}
                />
              </Route>
            </Route>

            {/* Solo administradores */}
            <Route element={<RutasAdmin />}>
              <Route path="/usuarios" element={<UsuariosPage />} />
            </Route>
          </Route>
        </Route>

        {/* 4. Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
