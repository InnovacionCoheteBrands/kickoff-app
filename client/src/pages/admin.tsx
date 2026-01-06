import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, RefreshCw, Image as ImageIcon, Calendar, Users } from "lucide-react";
import type { GeneratedImage } from "@shared/schema";

export default function Admin() {
  const [selectedImage, setSelectedImage] = useState<GeneratedImage | null>(null);

  const { data: images, isLoading, refetch, isRefetching } = useQuery<GeneratedImage[]>({
    queryKey: ["/api/images"],
  });

  const handleDownload = (image: GeneratedImage) => {
    const link = document.createElement("a");
    link.href = image.generatedImage;
    link.download = `worldcup-${image.team || "photo"}-${image.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatDate = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleDateString("es-MX", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const teamLabels: Record<string, string> = {
    mexico: "México",
    alemania: "Alemania",
    argentina: "Argentina",
    usa: "Estados Unidos",
    canada: "Canadá",
  };

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-display uppercase tracking-tight">
              Panel de Administración
            </h1>
            <p className="text-muted-foreground mt-1">
              Gestiona las imágenes generadas
            </p>
          </div>
          <Button
            onClick={() => refetch()}
            disabled={isRefetching}
            variant="outline"
            data-testid="button-refresh"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isRefetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-md bg-primary/10">
                <ImageIcon className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{images?.length || 0}</p>
                <p className="text-sm text-muted-foreground">Total de fotos</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="animate-pulse">
                <div className="aspect-video bg-muted" />
                <CardContent className="p-4">
                  <div className="h-4 bg-muted rounded w-1/2 mb-2" />
                  <div className="h-3 bg-muted rounded w-1/3" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : images && images.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {images.map((image) => (
              <Card key={image.id} className="overflow-hidden group">
                <div className="aspect-video relative">
                  <img
                    src={image.generatedImage}
                    alt={`Transformación ${image.id}`}
                    className="w-full h-full object-cover"
                    data-testid={`img-generated-${image.id}`}
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleDownload(image)}
                      data-testid={`button-download-${image.id}`}
                    >
                      <Download className="w-4 h-4 mr-1" />
                      Descargar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedImage(image)}
                      data-testid={`button-view-${image.id}`}
                    >
                      Ver
                    </Button>
                  </div>
                </div>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm font-medium">
                        {image.team ? teamLabels[image.team] || image.team : "Sin equipo"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Calendar className="w-3 h-3" />
                      {formatDate(image.createdAt)}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-12 text-center">
              <ImageIcon className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No hay imágenes</h3>
              <p className="text-muted-foreground">
                Las imágenes generadas aparecerán aquí.
              </p>
            </CardContent>
          </Card>
        )}

        {selectedImage && (
          <div
            className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedImage(null)}
            data-testid="modal-image-preview"
          >
            <div
              className="max-w-4xl w-full bg-background rounded-lg overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={selectedImage.generatedImage}
                alt={`Transformación ${selectedImage.id}`}
                className="w-full"
              />
              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {selectedImage.team ? teamLabels[selectedImage.team] || selectedImage.team : "Sin equipo"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(selectedImage.createdAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => handleDownload(selectedImage)}>
                    <Download className="w-4 h-4 mr-2" />
                    Descargar
                  </Button>
                  <Button variant="outline" onClick={() => setSelectedImage(null)}>
                    Cerrar
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
