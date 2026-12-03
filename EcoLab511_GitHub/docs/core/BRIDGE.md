# EcoLab Bridge 5.1

Studio 5.2 genera una tarea con texto breve y JSON compacto. `modulo` es la URL preconfigurada del módulo correspondiente. La IA consulta solo esa URL y declara `modulo_leido` si leyó el módulo completo. Si no puede leerlo, utiliza el contrato de la misma tarea y declara `modulo_no_accesible`. Una tarea anterior con `modulo: null` conserva la fuente `contrato_local`. Studio registra la fuente declarada por el chat.

La respuesta contiene `request_id`, `revision`, `fuente` y un `patch` con los campos permitidos, según los límites y opciones de la tarea. `context` y `patch` contienen datos, nunca código ejecutable. La tarea de mejora conserva el diseño y envía V1 y los cambios del borrador sin imágenes. El equipo revisa las diferencias antes de aplicar. Al cancelar queda registrada una ejecución sin confirmar.

El [esquema](bridge.schema.json) describe la respuesta. Studio valida también identificador, revisión, fuente, campos por acción y requisitos de evidencia al guardar. El formato de proyecto `ecolab5` conserva los borradores compatibles de versiones anteriores. Para una respuesta Bridge 5.0, genera una nueva tarea.
