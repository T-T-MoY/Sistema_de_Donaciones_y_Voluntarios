// src/controllers/donacionController.ts
import type { Request, Response, NextFunction } from 'express';
import { donacionService } from '../services/donacionService';
import { actorDesdeRequest } from '../middlewares/donacionAccess';

type Handler = (req: Request, res: Response) => Promise<void>;

const manejar =
  (fn: Handler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

const actor = (req: Request) => actorDesdeRequest(req);

export const donacionController = {
  campanasActivasPublicas: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.campanasActivas());
  }),

  registrarPublicaEconomica: manejar(async (req, res) => {
    res.status(201).json(await donacionService.registrarPublicaEconomica(req.body, req.file));
  }),

  fotos: manejar(async (req, res) => {
    res.status(200).json(await donacionService.listarFotos(actor(req), req.params.id));
  }),
  subirFotos: manejar(async (req, res) => {
    const files = (req.files ?? []) as Express.Multer.File[];
    res.status(201).json(await donacionService.registrarFotos(actor(req), req.params.id, files));
  }),
  verFoto: manejar(async (req, res) => {
    const foto = await donacionService.foto(actor(req), req.params.id, req.params.fotoId);
    const fs = await import('fs');
    const path = await import('path');
    const archivo = path.resolve(process.cwd(), 'storage', 'donaciones', foto.clave_almacenamiento);
    if (!fs.existsSync(archivo)) { res.status(404).json({ error: 'El archivo no está disponible.' }); return; }
    res.setHeader('Content-Type', foto.mime_type);
    res.setHeader('Content-Disposition', 'inline');
    fs.createReadStream(archivo).pipe(res);
  }),

  inventario: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.listarInventario());
  }),
  estantes: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.listarEstantes());
  }),
  crearEstante: manejar(async (req, res) => {
    res.status(201).json(await donacionService.crearEstante(actor(req), req.body));
  }),
  reubicarInventario: manejar(async (req, res) => {
    res.status(200).json(await donacionService.reubicarInventario(actor(req), req.params.id, req.body));
  }),

  catalogos: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.catalogos());
  }),

  campanasActivas: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.campanasActivas());
  }),

  buscarDonantes: manejar(async (req, res) => {
    res.status(200).json(await donacionService.buscarDonantes(req.query.q));
  }),

  crearDonanteRapido: manejar(async (req, res) => {
    res.status(201).json(await donacionService.crearDonanteRapido(actor(req), req.body));
  }),

  voluntariosRecojo: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.voluntariosRecojo());
  }),

  listarRecojosMapa: manejar(async (req, res) => {
    res.status(200).json(await donacionService.listarRecojosMapa(actor(req)));
  }),

  actualizarRecojo: manejar(async (req, res) => {
    res.status(200).json(await donacionService.actualizarRecojo(actor(req), req.params.id, req.body));
  }),

  gastosRecojo: manejar(async (req, res) => {
    res.status(200).json(await donacionService.listarGastosRecojo(req.query));
  }),

  fondoEconomico: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.obtenerFondoEconomico());
  }),

  beneficiariosAsignables: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.beneficiariosAsignables());
  }),

  listar: manejar(async (req, res) => {
    res.status(200).json(await donacionService.listar(actor(req), req.query));
  }),

  obtener: manejar(async (req, res) => {
    res.status(200).json(await donacionService.obtener(actor(req), req.params.id));
  }),

  registrarPropia: manejar(async (req, res) => {
    res.status(201).json(await donacionService.registrarPropia(actor(req), req.body));
  }),

  registrarPresencial: manejar(async (req, res) => {
    res.status(201).json(await donacionService.registrarPresencial(actor(req), req.body));
  }),

  modificar: manejar(async (req, res) => {
    res.status(200).json(await donacionService.modificar(actor(req), req.params.id, req.body));
  }),

  anular: manejar(async (req, res) => {
    res.status(200).json(await donacionService.anular(actor(req), req.params.id, req.body));
  }),

  auditoria: manejar(async (req, res) => {
    res.status(200).json(await donacionService.auditoria(req.params.id));
  }),

  asignables: manejar(async (req, res) => {
    res.status(200).json(await donacionService.asignables(req.query, actor(req)));
  }),

  registrarRecepcion: manejar(async (req, res) => {
    res.status(201).json(await donacionService.registrarRecepcion(actor(req), req.params.id, req.body));
  }),

  asignar: manejar(async (req, res) => {
    res.status(201).json(await donacionService.asignar(actor(req), req.params.id, req.body));
  }),

  cancelarAsignacion: manejar(async (req, res) => {
    res.status(200).json(await donacionService.cancelarAsignacion(actor(req), req.params.idAsignacion, req.body));
  }),

  listarAsignaciones: manejar(async (req, res) => {
    res.status(200).json(await donacionService.listarAsignaciones(req.query));
  }),

  entregasPendientes: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.entregasPendientes());
  }),

  historialEntregas: manejar(async (_req, res) => {
    res.status(200).json(await donacionService.historialEntregas());
  }),

  registrarEntrega: manejar(async (req, res) => {
    res.status(201).json(await donacionService.registrarEntrega(actor(req), req.body));
  }),

  reporte: manejar(async (req, res) => {
    res.status(200).json(await donacionService.reporte(actor(req), req.query));
  }),
  miUbicacion: manejar(async (req, res) => {
    res.status(200).json(await donacionService.miUbicacion(actor(req)));
  }),
};
